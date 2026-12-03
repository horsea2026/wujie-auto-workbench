// 把演示店铺恢复到初始状态。
//   npm run demo:reset           只重置演示店铺的线上状态（计划预算、启停）
//   npm run demo:reset -- --all  连工作台的演示数据库一起清空（分组、规则、执行记录都没了），下次启动从空库开始
// 不会动真实店铺的数据库。执行前先停掉工作台（Ctrl+C 或 npm run stop）。
import { rmSync } from "node:fs";
rmSync(new URL("../data/demo-store.json", import.meta.url), { force: true });
if (process.argv.includes("--all")) {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(new URL("../data/workbench-demo.db" + suffix, import.meta.url), { force: true });
  console.log("演示店铺和演示数据库都已清空");
} else console.log("演示店铺已重置");
