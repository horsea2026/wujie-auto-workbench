// 只更新连接器：把 connector/core 目录里的三个文件换成课程仓库的最新版，别的文件一律不动。
//   npm run update-connector                 从课程仓库取（需要能访问 GitHub、装了 git）
//   npm run update-connector -- --from 目录   从本机一个目录取（讲师发的压缩包解压后，指到里面放着 host.mjs 的那个目录）
// 你自己改过的前端、后端、数据库，以及 connector/config.json、connector/license.json 都不会被碰。
// 换下来的旧文件放在 data/connector-core-backup/ 里，新版有问题可以拷回去。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = process.env.WJ_CONNECTOR_REPO || "https://github.com/horsea2026/wujie-auto-workbench.git";
const BRANCH = process.env.WJ_CONNECTOR_BRANCH || "main";
const FILES = ["host.mjs", "runner.mjs", "manifest.json"];
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const core = join(root, "connector", "core");
const stop = message => { console.error("\n没有更新：" + message + "\n现有的连接器没有被改动。"); process.exit(1); };

// 清单里的版本号。清单的签名由连接器自己在运行时核对，这里只读内容。
function manifestOf(buffer) {
  try { return JSON.parse(Buffer.from(JSON.parse(buffer.toString("utf8")).body, "base64").toString("utf8")); } catch { return null; }
}
// 和连接器自检同一种算法：先去掉回车符再算摘要。
const digest = buffer => createHash("sha256").update(buffer.filter(byte => byte !== 0x0d)).digest("hex");

const fromAt = process.argv.indexOf("--from");
const fresh = {};
if (fromAt > 0) {
  const dir = resolve(process.argv[fromAt + 1] ?? "");
  for (const name of FILES) {
    if (!existsSync(join(dir, name))) stop(`在 ${dir} 里没有找到 ${name}。请指到放着 host.mjs、runner.mjs、manifest.json 的那个目录。`);
    fresh[name] = readFileSync(join(dir, name));
  }
} else {
  const git = args => execFileSync("git", args, { cwd: root, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  try { git(["rev-parse", "--git-dir"]); } catch { stop("这个目录不是用 git 下载的。请向课程方要连接器文件，解压后用 npm run update-connector -- --from 目录 来更新。"); }
  console.log("正在从课程仓库取连接器……");
  try { git(["fetch", "--quiet", "--depth", "1", REPO, BRANCH]); }
  catch (error) { stop("连不上课程仓库（" + String(error.stderr || error.message).trim().split("\n").pop() + "）。请检查网络后重试，或者用 --from 从本机目录更新。"); }
  for (const name of FILES) {
    try { fresh[name] = git(["show", `FETCH_HEAD:connector/core/${name}`]); }
    catch { stop(`课程仓库里没有 connector/core/${name}。`); }
  }
}

// 取回来的三个文件要自己对得上，避免只取到一半或下载坏了。
const next = manifestOf(fresh["manifest.json"]);
if (!next?.files) stop("取到的清单（manifest.json）读不出来。");
for (const name of ["host.mjs", "runner.mjs"]) if (digest(fresh[name]) !== next.files[name]) stop(`取到的 ${name} 和清单对不上，可能没有下载完整。请重试。`);

const current = existsSync(join(core, "manifest.json")) ? manifestOf(readFileSync(join(core, "manifest.json"))) : null;
const same = FILES.every(name => existsSync(join(core, name)) && readFileSync(join(core, name)).equals(fresh[name]));
if (same) { console.log(`连接器已经是最新版（${next.version}），不需要更新。`); process.exit(0); }

const backup = join(root, "data", "connector-core-backup", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(backup, { recursive: true }); mkdirSync(core, { recursive: true });
for (const name of FILES) if (existsSync(join(core, name))) copyFileSync(join(core, name), join(backup, name));
for (const name of FILES) writeFileSync(join(core, name), fresh[name]);
console.log(`连接器已更新：${current?.version ?? "旧版"} → ${next.version}（构建于 ${String(next.built_at).slice(0, 10)}）`);
console.log("旧文件备份在 " + backup);
console.log("请重启工作台让新版生效（后台运行的先执行 npm run stop，再 npm run bg）。");
