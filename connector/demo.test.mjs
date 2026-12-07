import { test, after } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { demo } from "./demo.mjs";
import { check, DEFAULT_CONFIG, mergeConfig } from "./guard.mjs";

const reset = () => rmSync(new URL("../data/demo-store.json", import.meta.url), { force: true });
after(reset); // 测试结束后恢复初始状态，不影响正在使用的演示店铺

test("采数：计划、单元、商品、店铺都有数据", async () => {
  reset();
  const plans = await demo.collectPlans();
  assert.equal(plans.rows.length, 18);
  assert.ok(plans.channels.find(c => c.channel === "keyword"));
  const units = await demo.collectUnits({ plan_ids: [plans.rows[0].plan_id] });
  assert.ok(units.rows.length >= 2);
  assert.ok((await demo.collectItems({ start: "2026-11-01", end: "2026-11-03" })).rows.length > 0);
  assert.ok((await demo.collectShop()).pay_amount !== undefined);
  // 分时数据：各小时相加等于计划合计
  const hourly = await demo.collectChannelHourly();
  const now = await demo.collectPlans();
  const spendOf = channel => hourly.rows.filter(r => r.channel === channel).reduce((sum, r) => sum + r.spend, 0);
  for (const c of now.channels) assert.ok(Math.abs(spendOf(c.channel) - c.spend) < 0.2, `${c.channel} 分时花费合计应等于计划合计`);
  assert.ok(Math.abs(spendOf("account") - now.channels.reduce((sum, c) => sum + c.spend, 0)) < 0.5);
  assert.ok(hourly.rows.every(r => Number.isInteger(r.hour) && r.hour >= 0 && r.hour <= 23));
  assert.equal(new Set((await demo.collectChannelHourly({ date: "2026-11-07" })).rows.filter(r => r.channel === "account").map(r => r.hour)).size, 24);
  const daily = await demo.collectPlanDaily({ start: "2026-11-01", end: "2026-11-07" });
  assert.equal(daily.rows.length, 18 * 7);
  // 历史日报明细：按计划汇总应等于计划日报
  const detail = await demo.collectDailyReport({ start: "2026-11-01", end: "2026-11-07" });
  assert.ok(detail.rows.every(r => r.plan_id && r.unit_id && r.biz_date >= "2026-11-01" && r.biz_date <= "2026-11-07"));
  const total = rows => rows.reduce((sum, r) => sum + r.spend, 0);
  assert.ok(Math.abs(total(detail.rows) - total(daily.rows)) < 5);
  await assert.rejects(demo.collectDailyReport({ start: "2026-10-01", end: "2026-11-07" }));
  assert.equal((await demo.reportReady()).ready, true);
});

test("测试模式：不在名单里的计划不放行", async () => {
  reset();
  const plan = (await demo.collectPlans()).rows.find(p => p.channel === "keyword");
  const action = { id: "a1", type: "set_budget", channel: plan.channel, plan_id: plan.plan_id, expected_current: plan.budget, target: plan.budget + 50 };
  const [stopped] = await demo.execute([action]);
  assert.equal(stopped.outcome, "blocked");
  assert.equal(stopped.code, "TEST_MODE_BLOCKED");
  await demo.setConfig({ test_mode: { plan_ids: [plan.plan_id] } });
  const [done] = await demo.execute([action]);
  assert.equal(done.outcome, "confirmed");
  assert.equal(done.after, plan.budget + 50);
  assert.equal((await demo.status()).daily_increase_used, 50);
});

test("当前值变了就不执行；启停能回读", async () => {
  reset();
  const plan = (await demo.collectPlans()).rows.find(p => p.status === "start");
  await demo.setConfig({ test_mode: { enabled: false } });
  const [changed] = await demo.execute([{ id: "b1", type: "set_budget", channel: plan.channel, plan_id: plan.plan_id, expected_current: plan.budget + 1, target: plan.budget + 10 }]);
  assert.equal(changed.code, "CURRENT_CHANGED");
  const pause = { id: "b2", type: "pause_plan", channel: plan.channel, plan_id: plan.plan_id, expected_current: "start", target: "pause" };
  assert.equal((await demo.execute([pause]))[0].outcome, "confirmed");
  assert.equal((await demo.recheck([pause]))[0].outcome, "confirmed");
});

test("安全上限和只降不升", () => {
  const config = mergeConfig(DEFAULT_CONFIG, { test_mode: { enabled: false } });
  const base = { id: "c", type: "set_budget", plan_id: "1", expected_current: 100 };
  assert.equal(check({ ...base, target: 400 }, 100, config, 0).code, "LIMIT_EXCEEDED");   // 单次 +300 > 100
  assert.equal(check({ ...base, target: 150 }, 100, config, 9960).code, "LIMIT_EXCEEDED"); // 每日总额：9960 + 50 > 10000
  assert.equal(check({ ...base, target: 150 }, 100, config, 9950), null);                    // 正好到 10000 放行
  assert.equal(check({ ...base, target: 150, policy: "lower_only" }, 100, config, 0).code, "LOWER_ONLY");
  assert.equal(check({ ...base, target: 80, policy: "lower_only" }, 100, config, 0), null);
  assert.equal(check({ ...base, target: 150 }, 100, config, 0), null);
});

test("安全上限的默认值和最高值", () => {
  assert.deepEqual(DEFAULT_CONFIG.limits, { max_plan_budget: 500, max_single_increase: 100, max_daily_increase_total: 10000 });
  assert.equal(mergeConfig(DEFAULT_CONFIG, { limits: { max_daily_increase_total: 100000 } }).limits.max_daily_increase_total, 100000);
  assert.throws(() => mergeConfig(DEFAULT_CONFIG, { limits: { max_daily_increase_total: 100001 } }), /100000/);
  assert.throws(() => mergeConfig(DEFAULT_CONFIG, { limits: { max_plan_budget: 10001 } }), /10000/);
  assert.throws(() => mergeConfig(DEFAULT_CONFIG, { limits: { max_single_increase: 1001 } }), /1000/);
});
