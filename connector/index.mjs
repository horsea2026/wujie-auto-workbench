// 连接器入口。工作台只从这里引入 connector，不直接碰 demo.mjs 或 core。
//
// 模式由环境变量 CONNECTOR_MODE 决定：
//   demo（默认）：演示店铺，虚构数据，不连任何平台
//   live        ：通过 ego 浏览器连接已登录的真实店铺，需要授权

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { demo } from "./demo.mjs";

const mode = process.env.CONNECTOR_MODE === "live" ? "live" : "demo";

async function live() {
  const core = fileURLToPath(new URL("./core/host.mjs", import.meta.url));
  if (!existsSync(core)) {
    throw new Error("没有找到真实店铺连接器（connector/core）。请确认已按课程说明完成安装，或先用演示模式：CONNECTOR_MODE=demo");
  }
  return (await import(new URL("./core/host.mjs", import.meta.url).href)).live;
}

const impl = mode === "live" ? await live() : demo;

export const connector = impl;
export const connectorMode = mode;
