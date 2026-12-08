// 动作放行前的统一检查：测试模式、安全上限、只降不升、当前值是否变化。
// 演示模式用这份；真实模式的同名逻辑在加密的连接器核心里，结果一致。

export const DEFAULT_CONFIG = {
  test_mode: { enabled: true, plan_ids: [] },
  limits: { max_plan_budget: 500, max_single_increase: 100, max_daily_increase_total: 10000 },
  // 采集节奏：尽量接近人工操作。start_jitter_max_s 是定时采数每次开始前随机等待的上限（从 1 秒起），
  // page_wait_max_s 是同一渠道翻页之间随机等待的上限（从 0.5 秒起）。
  pacing: { start_jitter_max_s: 30, page_wait_max_s: 5 },
};
export const PACING_RANGE = { start_jitter_max_s: [10, 60], page_wait_max_s: [2, 10] };

// 学员可以在工作台里调高或调低上限，但不能超过这里的硬顶。
// 每日全店加预算总额：大一点的店一天加的预算会超过 1 万，所以默认 1 万、最高 10 万。
export const HARD_CAPS = { max_plan_budget: 10000, max_single_increase: 1000, max_daily_increase_total: 100000 };

export function mergeConfig(base, patch = {}) {
  const out = structuredClone(base);
  if (patch.test_mode) {
    if (typeof patch.test_mode.enabled === "boolean") out.test_mode.enabled = patch.test_mode.enabled;
    if (Array.isArray(patch.test_mode.plan_ids))
      out.test_mode.plan_ids = [...new Set(patch.test_mode.plan_ids.map(String).filter(id => /^\d{1,64}$/.test(id)))];
  }
  for (const key of Object.keys(out.limits)) {
    const value = patch.limits?.[key];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error(`安全上限 ${key} 必须是不小于 0 的数字`);
    if (value > HARD_CAPS[key]) throw new Error(`安全上限 ${key} 最高只能设到 ${HARD_CAPS[key]} 元`);
    out.limits[key] = Math.round(value * 100) / 100;
  }
  out.pacing = { ...DEFAULT_CONFIG.pacing, ...out.pacing };
  for (const [key, [min, max]] of Object.entries(PACING_RANGE)) {
    const value = patch.pacing?.[key];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error(`采集等待上限 ${key} 只能设在 ${min} 到 ${max} 秒之间`);
    out.pacing[key] = Math.round(value * 10) / 10;
  }
  return out;
}

const blocked = (code, message) => ({ outcome: "blocked", code, message });

/** 平台最低日预算（元）。动作里带了 min_budget 就用它；没带时超级短视频按 100 元算，其余没有最低值。 */
export function minBudget(action) {
  if (typeof action.min_budget === "number" && action.min_budget > 0) return action.min_budget;
  return action.channel === "video" ? 100 : 0;
}

/**
 * @param action 待执行动作
 * @param current 平台上此刻的实际值（预算数字或 start/pause）
 * @param config 连接器配置
 * @param dailyUsed 今天已累计加的预算
 * @returns null 表示放行；否则返回拦截原因
 */
export function check(action, current, config, dailyUsed) {
  if (config.test_mode.enabled && !config.test_mode.plan_ids.includes(String(action.plan_id)))
    return blocked("TEST_MODE_BLOCKED", "测试模式未放行：该计划不在测试计划名单内");
  if (action.expected_current !== null && action.expected_current !== undefined && action.expected_current !== current)
    return blocked("CURRENT_CHANGED", `平台当前值是 ${current}，和提交时看到的 ${action.expected_current} 不一致`);
  if (action.type !== "set_budget") return null;
  if (typeof action.target !== "number" || !Number.isFinite(action.target) || action.target <= 0)
    return blocked("LIMIT_EXCEEDED", "目标预算必须是大于 0 的数字");
  if (typeof current !== "number") return blocked("CURRENT_CHANGED", "该计划当前没有日预算，无法调整");
  // 平台最低日预算：超级短视频计划、货品全站的全店分组计划是 100 元，低于它平台不会接受。
  const floor = minBudget(action);
  if (floor && action.target < floor) return blocked("MIN_BUDGET", `低于平台最低日预算 ${floor} 元（超级短视频计划、货品全站的全店分组计划），没有执行`);
  const increase = Math.round((action.target - current) * 100) / 100;
  if (action.policy === "lower_only" && increase > 0) return blocked("LOWER_ONLY", "该动作只允许调低预算");
  if (increase <= 0) return null;
  const { max_plan_budget, max_single_increase, max_daily_increase_total } = config.limits;
  if (action.target > max_plan_budget) return blocked("LIMIT_EXCEEDED", `超过单计划预算上限 ${max_plan_budget} 元`);
  if (increase > max_single_increase) return blocked("LIMIT_EXCEEDED", `单次加预算 ${increase} 元，超过上限 ${max_single_increase} 元`);
  if (dailyUsed + increase > max_daily_increase_total)
    return blocked("LIMIT_EXCEEDED", `今天已加预算 ${dailyUsed} 元，再加 ${increase} 元会超过每日上限 ${max_daily_increase_total} 元`);
  return null;
}
