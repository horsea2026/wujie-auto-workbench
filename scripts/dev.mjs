// 同时启动后端和前端；任意一个退出就全部退出。
import { spawn } from "node:child_process";
// 整条命令写成一个字符串交给系统的命令行：Windows 上 npm 是 .cmd，必须经过命令行才能启动；
// 不用“参数数组 + shell”的写法，新版 Node 会对它报 DEP0190 警告。
const procs = ["server", "web"].map(name =>
  spawn(`npm run ${name}`, { stdio: "inherit", shell: true, env: { ...process.env, NODE_OPTIONS: "--disable-warning=ExperimentalWarning" } }));
const stop = () => procs.forEach(p => p.kill());
procs.forEach(p => p.on("exit", code => { stop(); process.exit(code ?? 0); }));
process.on("SIGINT", stop); process.on("SIGTERM", stop);
console.log("\n工作台地址：http://127.0.0.1:5180\n");
