// 业务时间一律按北京时间，不依赖电脑的时区设置。
export function shanghaiNow(now = new Date()) {
  const t = new Date(now.getTime() + 8 * 3600_000);
  return {
    /** 业务日，例如 2026-12-01 */
    date: t.toISOString().slice(0, 10),
    hour: t.getUTCHours(), minute: t.getUTCMinutes(), second: t.getUTCSeconds(),
    /** 例如 2026-12-01 14:30:05 */
    text: t.toISOString().slice(0, 19).replace("T", " "),
  };
}
