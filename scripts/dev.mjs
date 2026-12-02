// 同时启动后端和前端；任意一个退出就全部退出。
import { spawn } from "node:child_process";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const procs = ["server", "web"].map(name =>
  spawn(npm, ["run", name], { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, NODE_OPTIONS: "--disable-warning=ExperimentalWarning" } }));
const stop = () => procs.forEach(p => p.kill());
procs.forEach(p => p.on("exit", code => { stop(); process.exit(code ?? 0); }));
process.on("SIGINT", stop); process.on("SIGTERM", stop);
console.log("\n工作台地址：http://127.0.0.1:5180\n");
