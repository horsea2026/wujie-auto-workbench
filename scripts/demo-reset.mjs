// 把演示店铺恢复到初始状态。
import { rmSync } from "node:fs";
rmSync(new URL("../data/demo-store.json", import.meta.url), { force: true });
console.log("演示店铺已重置");
