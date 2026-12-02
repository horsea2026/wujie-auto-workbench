// 工作台后端入口。新功能的接口放在 server/routes 下，各自一个文件，在这里注册。
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { connector, connectorMode } from "../connector/index.mjs";
import "./db";
import { shanghaiNow } from "./time";

const app = Fastify({ logger: { level: "warn" } });

app.get("/api/health", async () => ({ ok: true, time: shanghaiNow().text, connector_mode: connectorMode }));

// 连接器状态：店铺、授权、测试模式、安全上限
app.get("/api/connector/status", async () => connector.status());

// 统一错误格式：{ error: "给人看的中文说明" }
app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
  app.log.error(error);
  reply.status(error.statusCode ?? 500).send({ error: error.message });
});

// 打包后的前端由后端直接提供；开发时前端走 vite（5180 端口）
const dist = fileURLToPath(new URL("../web/dist/", import.meta.url));
if (existsSync(dist)) {
  app.register(fastifyStatic, { root: dist });
  app.setNotFoundHandler((request, reply) =>
    request.url.startsWith("/api/") ? reply.status(404).send({ error: "接口不存在" }) : reply.sendFile("index.html"));
}

const port = Number(process.env.WORKBENCH_API_PORT ?? 8820);
await app.listen({ host: "127.0.0.1", port });
console.log(`后端已启动：http://127.0.0.1:${port}（连接器模式：${connectorMode === "demo" ? "演示店铺" : "真实店铺"}）`);
