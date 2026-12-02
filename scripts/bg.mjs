// 后台运行工作台：不占着一个命令行窗口，关掉窗口也继续跑（定时任务要靠它一直开着）。
//   npm run bg      先打包页面，再在后台启动；地址 http://127.0.0.1:8820
//   npm run status  看是不是在跑
//   npm run stop    停掉
// 真实店铺：先设置 CONNECTOR_MODE=live 再执行 npm run bg。
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataDir = root + "data/";
const pidFile = dataDir + "workbench.pid", logFile = dataDir + "workbench.out";
const port = process.env.WORKBENCH_API_PORT ?? "8820";
const url = `http://127.0.0.1:${port}`;
const win = process.platform === "win32";

const readPid = () => (existsSync(pidFile) ? Number(readFileSync(pidFile, "utf8")) : 0);
const alive = pid => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch { return false; } };
const healthy = async () => { try { return (await fetch(url + "/api/health", { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };

async function start() {
  if (alive(readPid())) return console.log(`工作台已经在后台运行：${url}\n要重启请先执行 npm run stop`);
  if (await healthy()) return console.log(`${url} 已经有一个工作台在运行（可能是 npm run dev 开的窗口）。先把它关掉，再执行 npm run bg。`);
  console.log("正在打包页面，约需十几秒…");
  const build = spawnSync(win ? "npm.cmd" : "npm", ["run", "build"], { cwd: root, stdio: ["ignore", "ignore", "inherit"], shell: win });
  if (build.status !== 0) { console.log("打包失败，没有启动。把上面的报错发给 Codex 处理。"); process.exit(1); }
  mkdirSync(dataDir, { recursive: true });
  const out = openSync(logFile, "a");
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "tsx", "server/index.ts"],
    { cwd: root, detached: true, windowsHide: true, stdio: ["ignore", out, out], env: process.env });
  child.unref();
  writeFileSync(pidFile, String(child.pid));
  for (let i = 0; i < 20; i++) { if (await healthy()) break; await new Promise(r => setTimeout(r, 500)); }
  if (!(await healthy())) return console.log(`没有启动成功。打开 ${logFile} 看最后几行的报错。`);
  console.log(`工作台已在后台运行：${url}\n模式：${process.env.CONNECTOR_MODE === "live" ? "真实店铺" : "演示店铺"}\n现在可以关掉这个窗口。电脑不要关机、不要休眠。\n停止：npm run stop　　查看状态：npm run status　　日志：${logFile}`);
}

function stop() {
  const pid = readPid();
  if (!alive(pid)) { rmSync(pidFile, { force: true }); return console.log("后台没有工作台在运行。"); }
  if (win) spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" }); else process.kill(pid, "SIGTERM");
  rmSync(pidFile, { force: true });
  console.log("已停止。");
}

async function status() {
  const pid = readPid();
  if (alive(pid) && (await healthy())) console.log(`正在后台运行：${url}（进程号 ${pid}）`);
  else if (alive(pid)) console.log(`进程在（${pid}），但 ${url} 打不开。执行 npm run stop 后重新 npm run bg，或查看 ${logFile}`);
  else console.log("后台没有工作台在运行。");
}

await ({ start, stop, status }[process.argv[2] ?? "start"] ?? start)();
