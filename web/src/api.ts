// 所有接口请求都走这里。失败时抛出带中文说明的错误，页面负责显示。
export async function api<T>(path: string, options?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch("/api" + path, {
    method: options?.method ?? (options?.body === undefined ? "GET" : "POST"),
    headers: options?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: options?.body === undefined ? undefined : JSON.stringify(options.body),
  }).catch(() => { throw new Error("无法连接工作台后端，请确认 npm run dev 还在运行"); });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `请求失败（${response.status}）`);
  return data as T;
}

// 显示规则：没有数据一律显示“—”，永远不用 0 代替缺失。
const MISSING = "—";
const group = (value: number, digits: number) => value.toLocaleString("zh-CN", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−");
/** 金额：¥ + 千分位 + 两位小数。 */
export const money = (value: number | null | undefined) => (value == null ? MISSING : (value < 0 ? "−¥" : "¥") + group(Math.abs(value), 2));
/** 个数：千分位，不带小数。 */
export const num = (value: number | null | undefined) => (value == null ? MISSING : group(value, 0));
/** 比值（投产比）：两位小数。 */
export const ratio = (value: number | null | undefined) => (value == null ? MISSING : group(value, 2));
/** 百分比：传 0.105 显示 10.5%。 */
export const pct = (value: number | null | undefined, digits = 1) => (value == null ? MISSING : group(value * 100, digits) + "%");
