// SQLite 数据库。文件在 data/workbench-demo.db（演示店铺）或 data/workbench-live.db（真实店铺），表结构由 server/migrations 下的 .sql 文件按文件名顺序建立。
// 新增表：在 migrations 里加一个编号更大的 .sql 文件，不要改已有文件。
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dataDir = fileURLToPath(new URL("../data/", import.meta.url));
const migrationsDir = fileURLToPath(new URL("./migrations/", import.meta.url));
mkdirSync(dataDir, { recursive: true });

// 演示店铺和真实店铺各用一个库，切换模式时数据不会混在一起。
const mode = process.env.CONNECTOR_MODE === "live" ? "live" : "demo";
export const db = new DatabaseSync(dataDir + `workbench-${mode}.db`);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.exec("CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");

const applied = new Set(db.prepare("SELECT name FROM _migrations").all().map(r => String(r.name)));
for (const name of readdirSync(migrationsDir).filter(f => f.endsWith(".sql")).sort()) {
  if (applied.has(name)) continue;
  db.exec("BEGIN");
  try {
    db.exec(readFileSync(migrationsDir + name, "utf8"));
    db.prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)").run(name, new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}

/** 读写 settings 表里的一项配置，值以 JSON 保存。 */
export function getSetting<T>(key: string, fallback: T): T {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? (JSON.parse(String(row.value)) as T) : fallback;
}
export function setSetting(key: string, value: unknown): void {
  db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .run(key, JSON.stringify(value), new Date().toISOString());
}
