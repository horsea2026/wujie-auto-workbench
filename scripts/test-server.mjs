// 运行 server/ 下所有 *.test.ts（各模块的规则测试）。还没有测试文件时直接通过。
// 自己找文件再交给 node:test，是为了在 Windows 和各版本 Node 上行为一致（命令行里的通配符各处不一样）。
import { readdirSync } from "node:fs";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("../server/", import.meta.url));
const files = readdirSync(dir, { recursive: true }).filter(f => String(f).endsWith(".test.ts")).map(f => dir + f);
if (!files.length) { console.log("server/ 下还没有测试文件"); process.exit(0); }
run({ files, concurrency: false }).on("test:fail", () => { process.exitCode = 1; }).compose(spec).pipe(process.stdout);
