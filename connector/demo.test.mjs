import { test, after } from "node:test";
import assert from "node:assert/strict";
import { rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, DEFAULT_CONFIG, mergeConfig, minBudget } from "./guard.mjs";

// 测试用自己的临时文件当演示店铺，不动 data/demo-store.json（正在使用的演示店铺的测试名单、预算、开关都保持原样）。
const DIR = mkdtempSync(join(tmpdir(), "wujie-demo-test-"));
process.env.DEMO_STORE_FILE = join(DIR, "demo-store.json");
const { demo } = await import("./demo.mjs");
const reset = () => rmSync(process.env.DEMO_STORE_FILE, { force: true });
after(() => rmSync(DIR, { recursive: true, force: true }));

test("采数：计划、单元、商品、店铺都有数据", async () => {
  reset();
  const plans = await demo.collectPlans();
  assert.equal(plans.rows.length, 19);
  assert.deepEqual(plans.channels.map(c => c.channel).sort(), ["audience", "keyword", "site", "video"]);
  assert.ok(Number.isInteger(plans.requests) && plans.requests > 0);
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
  assert.equal(daily.rows.length, 19 * 7);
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

test("四个渠道：可以只采其中几个；货品全站有三类计划", async () => {
  reset();
  const all = (await demo.collectPlans()).rows;
  assert.deepEqual(all.filter(p => p.channel === "site").map(p => p.site_mode).sort(), ["group", "item", "shop"]);
  assert.ok(all.filter(p => p.channel !== "site").every(p => p.site_mode === null));
  assert.equal(all.filter(p => p.channel === "video").length, 2);
  const some = await demo.collectPlans({ channels: ["video", "site"] });
  assert.deepEqual([...new Set(some.rows.map(p => p.channel))].sort(), ["site", "video"]);
  const units = await demo.collectUnits({ channels: ["site"] });
  assert.ok(units.rows.length > 0 && units.rows.every(u => u.channel === "site"));
  assert.ok(Number.isInteger(units.requests));
  await assert.rejects(demo.collectPlans({ channels: ["live"] }));
  await assert.rejects(demo.collectPlans({ channels: [] }));
  const hourly = await demo.collectChannelHourly();
  assert.ok(hourly.rows.every(r => ["keyword", "audience", "video", "site", "account"].includes(r.channel)));
  assert.ok(Number.isInteger(hourly.requests));
});

test("最低日预算：超级短视频和全店分组计划低于 100 元不执行", async () => {
  reset();
  const plans = (await demo.collectPlans()).rows;
  for (const p of plans) assert.equal(p.min_budget, p.channel === "video" || p.site_mode === "group" ? 100 : null);
  await demo.setConfig({ test_mode: { enabled: false } });
  const act = (plan, target, id) => ({ id, type: "set_budget", channel: plan.channel, plan_id: plan.plan_id, expected_current: plan.budget, target });
  const video = plans.find(p => p.channel === "video"), group = plans.find(p => p.site_mode === "group");
  const item = plans.find(p => p.site_mode === "item"), keyword = plans.find(p => p.channel === "keyword");
  const [a, b, c, d, e] = await demo.execute([act(video, 99, "m1"), act(group, 60, "m2"), act(item, 60, "m3"), act(keyword, 60, "m4"), act(video, 100, "m5")]);
  assert.deepEqual([a.outcome, a.code], ["blocked", "MIN_BUDGET"]);
  assert.deepEqual([b.outcome, b.code], ["blocked", "MIN_BUDGET"]);
  assert.equal(c.outcome, "confirmed"); // 商品计划没有最低值
  assert.equal(d.outcome, "confirmed");
  assert.equal(e.outcome, "confirmed"); // 正好 100 元可以
  // 放行检查本身：动作没带 min_budget 时，超级短视频按 100 元算
  const config = mergeConfig(DEFAULT_CONFIG, { test_mode: { enabled: false } });
  assert.equal(minBudget({ channel: "video" }), 100);
  assert.equal(minBudget({ channel: "site" }), 0);
  assert.equal(minBudget({ channel: "site", min_budget: 100 }), 100);
  assert.equal(check({ type: "set_budget", channel: "video", plan_id: "1", expected_current: 200, target: 90 }, 200, config, 0).code, "MIN_BUDGET");
  assert.equal(check({ type: "set_budget", channel: "audience", plan_id: "1", expected_current: 200, target: 90 }, 200, config, 0), null);
});

test("单元：只返回有花费的单元；全量读法另带完整清单；已删除单元不能执行动作", async () => {
  reset();
  const plans = (await demo.collectPlans()).rows;
  const spent = await demo.collectUnits();
  assert.equal(spent.scope, "spent");
  assert.equal(spent.all_units, undefined);
  // 只有有花费计划下、自己也有花费的单元，按花费从高到低
  const spentPlans = new Set(plans.filter(p => p.spend > 0).map(p => p.plan_id));
  assert.ok(spent.rows.length > 0 && spent.rows.every(u => u.spend > 0 && spentPlans.has(u.plan_id)));
  assert.deepEqual(spent.rows.map(u => u.spend), [...spent.rows.map(u => u.spend)].sort((a, b) => b - a));
  // 每个渠道的单元花费合计等于这个渠道计划花费合计（差在分摊时的四舍五入）
  for (const c of spent.channels) {
    assert.equal(c.complete, true);
    const planSpend = plans.filter(p => p.channel === c.channel).reduce((s, p) => s + p.spend, 0);
    assert.ok(Math.abs(c.spend - planSpend) < 0.5, `${c.channel} ${c.spend} ${planSpend}`);
  }
  // 全量读法：有花费的单元完全相同，另带关键词、人群全部单元的清单（没有指标，不含已删除单元）
  const full = await demo.collectUnits({ scope: "all" });
  assert.deepEqual(full.rows.map(u => u.unit_id), spent.rows.map(u => u.unit_id));
  assert.ok(full.all_units.length > 0 && full.all_units.every(u => ["keyword", "audience"].includes(u.channel) && u.spend === undefined && u.status !== "deleted"));
  await assert.rejects(demo.collectUnits({ scope: "everything" }));
  // 已删除单元：出现在有花费的单元里，不能执行动作
  const gone = spent.rows.filter(u => u.status === "deleted");
  assert.equal(gone.length, 1);
  assert.equal(gone[0].item_id, null);
  const [r] = await demo.execute([{ id: "d1", type: "pause_unit", channel: gone[0].channel, plan_id: gone[0].plan_id, unit_id: gone[0].unit_id, target: "pause" }]);
  assert.deepEqual([r.outcome, r.code], ["failed", "UNIT_DELETED"]);
});

test("周期预算计划：没有日预算，不能在计划上开关，只能开关单元", async () => {
  reset();
  const plans = (await demo.collectPlans()).rows;
  const period = plans.filter(p => p.budget_type === "period");
  assert.equal(period.length, 1);
  const [p] = period;
  assert.deepEqual([p.channel, p.budget, p.status], ["audience", null, "start"]);
  assert.ok(p.period_budget > 0 && p.period_start <= p.period_end && p.period_units.length > 0);
  assert.ok(plans.filter(x => x.budget_type === "daily").every(x => x.period_budget === null && x.period_units === null));
  await demo.setConfig({ test_mode: { enabled: true, plan_ids: [p.plan_id] } });
  // 计划维度的动作平台不支持
  const [r] = await demo.execute([{ id: "p1", type: "pause_plan", channel: p.channel, plan_id: p.plan_id, expected_current: "start", target: "pause", reason: "测试" }]);
  assert.deepEqual([r.outcome, r.code], ["failed", "PLATFORM_REJECTED"]);
  // 关掉全部单元，计划就是暂停；再开一个单元，计划又是开启
  const off = await demo.execute(p.period_units.map((u, i) => ({ id: "u" + i, type: "pause_unit", channel: p.channel, plan_id: p.plan_id, unit_id: u.unit_id, expected_current: "start", target: "pause", reason: "测试" })));
  assert.ok(off.every(x => x.outcome === "confirmed"));
  assert.equal((await demo.collectPlans()).rows.find(x => x.plan_id === p.plan_id).status, "pause");
  const [on] = await demo.execute([{ id: "s1", type: "start_unit", channel: p.channel, plan_id: p.plan_id, unit_id: p.period_units[0].unit_id, expected_current: "pause", target: "start", reason: "测试" }]);
  assert.equal(on.outcome, "confirmed");
  assert.equal((await demo.collectPlans()).rows.find(x => x.plan_id === p.plan_id).status, "start");
});
