// 演示店铺：一家虚构的店，花费随时间增长，能接受改预算和启停。
// 用途：没有真实店铺或不想动真实店铺时，照样能把“采数 → 规则 → 动作 → 回读”跑通。
// 所有数据都是编出来的，状态保存在 data/demo-store.json。

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { DEFAULT_CONFIG, mergeConfig, check } from "./guard.mjs";

// 测试时用环境变量 DEMO_STORE_FILE 指到临时文件，不动正在使用的演示店铺。
const FILE = process.env.DEMO_STORE_FILE || fileURLToPath(new URL("../data/demo-store.json", import.meta.url));
const round = n => Math.round(n * 100) / 100;
const ratio = (a, b) => (b > 0 ? round(a / b) : null);

/** 北京时间的日期和当天已过去的小时数。 */
export function shanghai(now = new Date()) {
  const t = new Date(now.getTime() + 8 * 3600_000);
  return { date: t.toISOString().slice(0, 10), hours: t.getUTCHours() + t.getUTCMinutes() / 60 + t.getUTCSeconds() / 3600 };
}

// 固定种子的伪随机，保证每台电脑生成的演示数据一样。
function rng(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const ITEMS = [
  ["880001", "旅行U型枕 记忆棉护颈"], ["880002", "桌面纸巾盒 轻奢收纳"], ["880003", "便携保温杯 500ml"],
  ["880004", "车载香薰 出风口夹"], ["880005", "折叠收纳箱 大号"], ["880006", "硅胶厨房铲勺套装"],
];
const SCENES = { keyword: "关键词推广", audience: "人群推广", video: "超级短视频", site: "货品全站推广" };
// 能采数和执行动作的四个渠道。
const CHANNELS = Object.keys(SCENES);
// 货品全站的三类计划：全店分组、商品计划、全店托管。其他渠道没有这个属性。
const SITE_MODES = ["group", "item", "shop"];
// 演示数据的版本：计划的构成变了就加一，旧的 demo-store.json 会按新构成重建（配置保留）。
const STORE_VERSION = 3;

function seedPlans() {
  const plans = [];
  // [渠道, 数量, 表现档位列表]：good 好计划 / mid 一般 / bad 差计划
  const layout = [["keyword", 8], ["audience", 6], ["video", 2], ["site", 3]];
  // dead：只花钱、没有加购也没有成交，用来演示自动关闭
  const grades = ["good", "good", "mid", "dead", "bad", "bad", "mid", "good"];
  let n = 0;
  for (const [channel, count] of layout) {
    for (let i = 0; i < count; i++) {
      const id = String(70010001 + n);
      const r = rng(id);
      const grade = grades[n % grades.length];
      const item = ITEMS[n % ITEMS.length];
      const budget = [100, 150, 200, 300, 500][Math.floor(r() * 5)];
      plans.push({
        channel, plan_id: id, plan_name: `${item[1].split(" ")[0]}-${SCENES[channel]}-${i + 1}`,
        scene_name: SCENES[channel], status: n % 9 === 8 ? "pause" : "start", budget,
        site_mode: channel === "site" ? SITE_MODES[i % SITE_MODES.length] : null,
        grade,
        // 每小时基础花费：好计划烧得快（容易下午断流），差计划也在烧（空烧）
        rate: round(budget * (grade === "good" ? 0.11 : grade === "mid" ? 0.06 : grade === "dead" ? 0.04 : 0.07) * (0.8 + r() * 0.4)),
        cart_cost: round(grade === "good" ? 3 + r() * 2 : grade === "mid" ? 6 + r() * 3 : 22 + r() * 18),
        roi: round(grade === "good" ? 5 + r() * 3 : grade === "mid" ? 2.5 + r() * 2 : 0.5 + r() * 1.2),
        dead: grade === "dead",
        cpc: round(grade === "good" || grade === "mid" ? 0.6 + r() * 1.2 : 2.2 + r() * 1.3),
        spend: 0,
        units: Array.from({ length: 2 + Math.floor(r() * 3) }, (_, u) => {
          const it = ITEMS[(n + u) % ITEMS.length];
          return { unit_id: `${id}${u + 1}`, unit_name: `${it[1].split(" ")[0]}-单元${u + 1}`, item_id: it[0], item_name: it[1], status: "start", share: 0.5 + r() };
        }),
      });
      // 第一条关键词计划里放一个“已删除单元”：平台单元列表里已经没有它，只有当天删除前的花费还在报表里。
      // 人群渠道里放一条周期预算计划（人群超市）：没有日预算，不能在计划上开关，只能开关它的单元。它是“只花钱没转化”的那一档，用来演示按单元关闭计划。
      if (n === 11) Object.assign(plans[n], { plan_name: `人群超市_${item[1].split(" ")[0]}`, budget: null, period: { total: 2000, before: 3, after: 10 } });
      if (n === 0) plans[0].units.push({ unit_id: `${id}9`, unit_name: "已删除的旧单元", item_id: null, item_name: null, status: "deleted", share: 0.2 });
      n++;
    }
  }
  return plans;
}

function load() {
  const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null;
  if (old?.version === STORE_VERSION) return old;
  const { date, hours } = shanghai();
  const state = { version: STORE_VERSION, date, ticked_hours: 0, plans: seedPlans(), config: old?.config ?? structuredClone(DEFAULT_CONFIG), daily_increase: { date, used: 0 } };
  // 首次打开时把今天已过去的时间补上，页面一上来就有数据
  advance(state, date, hours);
  return state;
}

function save(state) {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(state));
}

// 一天内的流量曲线：凌晨低，中午和晚上高。
const curve = h => (h < 7 ? 0.25 : h < 11 ? 0.9 : h < 14 ? 1.3 : h < 19 ? 1.0 : h < 23 ? 1.5 : 0.7);

function advance(state, date, hours) {
  if (state.date !== date) {
    state.date = date; state.ticked_hours = 0;
    for (const p of state.plans) p.spend = 0;
  }
  if (state.daily_increase.date !== date) state.daily_increase = { date, used: 0 };
  const step = 1 / 12; // 5 分钟一步
  for (let h = state.ticked_hours; h + step <= hours; h += step) {
    for (const p of state.plans) {
      if (p.status !== "start" || !p.units.some(u => u.status === "start")) continue;
      p.spend = round(Math.min(p.budget ?? Infinity, p.spend + p.rate * curve(h) * step));
    }
    state.ticked_hours = h + step;
  }
}

function open() {
  const state = load();
  const { date, hours } = shanghai();
  advance(state, date, hours);
  save(state);
  return state;
}

function metrics(spend, p) {
  const cart_count = p.dead ? 0 : Math.floor(spend / p.cart_cost);
  const gmv = p.dead ? 0 : round(spend * p.roi);
  const clicks = Math.floor(spend / p.cpc);
  return {
    spend: round(spend), impressions: clicks * 28, clicks, cart_count, cart_cost: ratio(spend, cart_count),
    orders: Math.floor(gmv / 59), gmv, roi: ratio(gmv, spend), cpc: ratio(spend, clicks),
    // 直接加购、直接成交：点了广告的这个商品本身带来的那部分
    cart_direct: Math.floor(cart_count * 0.7), orders_direct: Math.floor(Math.floor(gmv / 59) * 0.8),
    // 直接成交金额和直接投产比：演示店铺里按总成交的七成五算
    gmv_direct: round(gmv * 0.75), roi_direct: ratio(round(gmv * 0.75), spend),
  };
}

// 平台最低日预算：超级短视频计划、货品全站的全店分组计划是 100 元，其余没有。
const minBudgetOf = p => (p.channel === "video" || p.site_mode === "group" ? 100 : null);

const shiftDate = (date, n) => new Date(Date.parse(date + "T00:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
// 周期预算计划的开关按单元推算：至少一个单元开着就是投放中。
const statusOf = p => (p.period ? (p.units.some(u => u.status === "start") ? "start" : "pause") : p.status);
const planRow = (p, date) => ({
  channel: p.channel, plan_id: p.plan_id, plan_name: p.plan_name, scene_name: p.scene_name,
  status: statusOf(p), budget: p.budget, ...metrics(p.spend, p),
  site_mode: p.site_mode ?? null, min_budget: minBudgetOf(p),
  budget_type: p.period ? "period" : "daily", period_budget: p.period ? p.period.total : null,
  period_start: p.period ? shiftDate(date, -p.period.before) : null, period_end: p.period ? shiftDate(date, p.period.after) : null,
  period_units: p.period ? p.units.filter(u => u.status !== "deleted").map(u => ({ unit_id: u.unit_id, status: u.status })) : null,
});

/** 要采哪些渠道：不传就是四个渠道。 */
function pickChannels(channels) {
  if (channels === undefined) return CHANNELS;
  if (!Array.isArray(channels) || !channels.length || new Set(channels).size !== channels.length || channels.some(c => !CHANNELS.includes(c)))
    throw new Error("channels 只能从 keyword、audience、video、site 里选，至少一个，不能重复");
  return channels;
}

// 单元当天的数据。指标口径和计划一样，是实时报表的末次点击归因。
function unitRows(p) {
  const total = p.units.reduce((s, u) => s + u.share, 0);
  return p.units.map(u => ({
    channel: p.channel, plan_id: p.plan_id, unit_id: u.unit_id, unit_name: u.unit_name,
    item_id: u.item_id, item_name: u.item_name, status: u.status,
    ...metrics(p.spend * u.share / total, p),
  }));
}

function sumChannels(rows) {
  const map = new Map();
  for (const r of rows) {
    const c = map.get(r.channel) ?? { channel: r.channel, spend: 0, cart_count: 0, gmv: 0 };
    c.spend += r.spend; c.cart_count += r.cart_count; c.gmv += r.gmv;
    map.set(r.channel, c);
  }
  return [...map.values()].map(c => ({ ...c, spend: round(c.spend), gmv: round(c.gmv), cart_cost: ratio(c.spend, c.cart_count), roi: ratio(c.gmv, c.spend) }));
}

/** 某个历史日的全天数据：用种子生成，同一天每次结果相同。 */
function historyDay(p, date) {
  const r = rng(p.plan_id + date);
  const spend = round(Math.min(p.budget ?? 9999, p.rate * 14 * (0.6 + r() * 0.6)));
  return metrics(spend, { ...p, roi: p.roi * (0.8 + r() * 0.4), cart_cost: p.cart_cost * (0.8 + r() * 0.4) });
}

function days(start, end) {
  const out = [];
  for (let t = Date.parse(start + "T00:00:00Z"); t <= Date.parse(end + "T00:00:00Z") && out.length < 30; t += 86400_000)
    out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/**
 * 把每条计划一天的数据摊到各小时，再按渠道汇总。
 * 花费按流量曲线摊；每小时的加购成本和投产比各自上下浮动，所以不同小时的表现不一样，
 * 但一天加起来仍等于计划当天的合计。upto 是今天已经过去的小时数（历史日传 24）。
 */
function channelHours(state, date, upto) {
  const cells = new Map(); // "渠道:小时" → 未取整的累计
  const add = (channel, hour, spend, cart, gmv) => {
    for (const ch of [channel, "account"]) {
      const c = cells.get(ch + ":" + hour) ?? { channel: ch, hour, spend: 0, cart: 0, gmv: 0 };
      c.spend += spend; c.cart += cart; c.gmv += gmv;
      cells.set(ch + ":" + hour, c);
    }
  };
  const last = Math.min(23, Math.floor(upto));
  for (const p of state.plans) {
    const day = date === state.date ? metrics(p.spend, p) : historyDay(p, date);
    const r = rng(p.plan_id + date + "hours");
    const hours = [];
    for (let h = 0; h <= last; h++) {
      const w = curve(h) * Math.min(1, upto - h) * (0.75 + r() * 0.5);
      hours.push({ h, w, cart: w / (0.7 + r() * 0.6), gmv: w * (0.5 + r()) });
    }
    const total = k => hours.reduce((sum, x) => sum + x[k], 0) || 1;
    const tw = total("w"), tc = total("cart"), tg = total("gmv");
    for (const x of hours) add(p.channel, x.h, day.spend * x.w / tw, day.cart_count * x.cart / tc, day.gmv * x.gmv / tg);
  }
  // 加购数是整数：按累计值取整再相减，保证各小时相加等于全天合计
  const rows = [], carry = new Map();
  for (const c of [...cells.values()].sort((a, b) => a.hour - b.hour)) {
    const before = carry.get(c.channel) ?? 0, after = before + c.cart;
    carry.set(c.channel, after);
    rows.push({ channel: c.channel, hour: c.hour, spend: round(c.spend), cart_count: Math.round(after) - Math.round(before), gmv: round(c.gmv) });
  }
  return rows;
}

const stamp = state => ({ collected_at: new Date().toISOString(), biz_date: state.date });

function currentOf(state, action) {
  const plan = state.plans.find(p => p.plan_id === String(action.plan_id));
  if (!plan) return { plan: null };
  if (action.type === "set_budget") return { plan, current: plan.budget };
  if (action.type.endsWith("_plan")) return { plan, current: statusOf(plan) };
  const unit = plan.units.find(u => u.unit_id === String(action.unit_id));
  return { plan, unit, current: unit?.status ?? null };
}

function receipt(action, fields) {
  return { id: action.id, before: null, after: null, readback_at: null, ...fields };
}

export const demo = {
  async status() {
    const state = open();
    return {
      mode: "demo", ok: true, code: "OK",
      shop: { name: "演示旗舰店（虚构数据）", member_id: "0000000000" },
      license: { valid: true, expires_at: null },
      config: state.config, daily_increase_used: state.daily_increase.used,
    };
  },
  // requests 是这次发给平台的请求数。演示店铺不连平台，这里按真实店铺的大致规律给一个模拟值，方便工作台把这一项显示出来。
  async collectPlans(options = {}) {
    const state = open();
    const channels = pickChannels(options.channels);
    const rows = state.plans.filter(p => channels.includes(p.channel)).map(p => planRow(p, state.date));
    // 真实店铺：每个渠道读一次计划列表（货品全站读两次），再查一次实时报表，另有 4 次登录校验
    return { ...stamp(state), rows, channels: sumChannels(rows), requests: channels.length + (channels.includes("site") ? 1 : 0) + 5 };
  },
  // 单元：默认（scope 为 "spent"）只查今天有花费的计划，返回有花费的单元，按花费从高到低；
  // scope 为 "all" 是每天那一次全量读法，另外带回关键词、人群全部单元的清单 all_units（没有指标）。两种读法的 rows 相同。
  async collectUnits(options = {}) {
    const state = open();
    const channels = pickChannels(options.channels);
    const scope = options.scope ?? "spent";
    if (!["spent", "all"].includes(scope)) throw new Error('scope 只能是 "spent" 或 "all"');
    const ids = options.plan_ids?.map(String);
    const plans = state.plans.filter(p => channels.includes(p.channel) && (!ids || ids.includes(p.plan_id)));
    const rows = plans.filter(p => p.spend > 0).flatMap(unitRows).filter(u => u.spend > 0).sort((a, b) => b.spend - a.spend);
    const summary = channels.map(channel => {
      const own = rows.filter(r => r.channel === channel);
      return { channel, complete: true, units: own.length, spend: round(own.reduce((s, r) => s + r.spend, 0)) };
    });
    // 真实店铺：每个渠道读一次计划列表（货品全站读两次）、查一次计划报表；有花费的渠道再各读一次单元列表、查一次单元报表；另有 4 次登录校验
    const spentChannels = summary.filter(c => c.units > 0).length;
    const requests = channels.length + (channels.includes("site") ? 1 : 0) + 1 + spentChannels * 2 + 4;
    const all_units = plans.filter(p => ["keyword", "audience"].includes(p.channel)).flatMap(p => p.units.filter(u => u.status !== "deleted").map(u => ({
      channel: p.channel, plan_id: p.plan_id, unit_id: u.unit_id, unit_name: u.unit_name, status: u.status, item_id: u.item_id, item_name: u.item_name })));
    return { ...stamp(state), rows, channels: summary, scope, ...(scope === "all" ? { all_units } : {}), requests };
  },
  // 历史日报明细：日期 × 计划 × 单元 × 商品。计划日报、单元日报、商品日报都从这一份汇总出来。
  async collectDailyReport({ start, end }) {
    const state = open();
    if (Date.parse(end) - Date.parse(start) > 29 * 86400_000) throw new Error("一次最多查 30 天");
    const list = days(start, end);
    if (end >= state.date) throw new Error("历史数据不含今天，结束日期最晚是昨天");
    const keys = ["cart_count", "orders", "impressions", "clicks", "cart_direct", "orders_direct"];
    const rows = [];
    for (const date of list) for (const p of state.plans) {
      const day = historyDay(p, date); const units = p.units.filter(u => u.status !== "deleted"), total = units.reduce((s, u) => s + u.share, 0);
      for (const u of units) {
        const k = u.share / total;
        rows.push({ biz_date: date, channel: p.channel, plan_id: p.plan_id, plan_name: p.plan_name, unit_id: u.unit_id, unit_name: u.unit_name,
          item_id: u.item_id, item_name: u.item_name, spend: round(day.spend * k), gmv: round(day.gmv * k), gmv_direct: round(day.gmv_direct * k),
          ...Object.fromEntries(keys.map(key => [key, Math.round(day[key] * k)])) });
      }
    }
    return { collected_at: new Date().toISOString(), start, end, rows, skipped: 0 };
  },
  // 昨日报表是否已出。演示店铺里总是已出。
  async reportReady() {
    const state = open();
    const date = new Date(Date.parse(state.date + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
    const spend = round(state.plans.reduce((s, p) => s + historyDay(p, date).spend, 0));
    return { date, ready: true, spend, hours: Array.from({ length: 24 }, (_, hour) => ({ hour, spend: round(spend / 24) })) };
  },
  async collectItems({ start, end }) {
    const state = open();
    const rows = [];
    for (const date of days(start, end)) {
      if (date >= state.date) continue; // 今天的商品数据用单元数据汇总
      const map = new Map();
      for (const p of state.plans) {
        const day = historyDay(p, date); const units = p.units.filter(u => u.status !== "deleted"), total = units.reduce((s, u) => s + u.share, 0);
        for (const u of units) {
          const key = u.item_id + p.channel, k = u.share / total;
          const it = map.get(key) ?? { item_id: u.item_id, item_name: u.item_name, channel: p.channel, biz_date: date, spend: 0, cart_count: 0, orders: 0, gmv: 0, impressions: 0, clicks: 0, cart_direct: 0, orders_direct: 0 };
          it.spend += day.spend * k; it.cart_count += day.cart_count * k; it.orders += day.orders * k; it.gmv += day.gmv * k;
          it.impressions += day.impressions * k; it.clicks += day.clicks * k; it.cart_direct += day.cart_direct * k; it.orders_direct += day.orders_direct * k;
          map.set(key, it);
        }
      }
      for (const it of map.values()) rows.push({ ...it, spend: round(it.spend), gmv: round(it.gmv), ...Object.fromEntries(["cart_count", "orders", "impressions", "clicks", "cart_direct", "orders_direct"].map(k => [k, Math.round(it[k])])) });
    }
    return { ...stamp(state), rows };
  },
  async collectPlanDaily({ start, end }) {
    const state = open();
    const rows = [];
    for (const date of days(start, end).slice(0, 15)) {
      if (date >= state.date) continue; // 今天的数据用 collectPlans
      for (const p of state.plans) {
        const d = historyDay(p, date);
        // 和真实店铺一样：计划日报没有“直接”两项
        rows.push({ biz_date: date, channel: p.channel, plan_id: p.plan_id, plan_name: p.plan_name, spend: d.spend, cart_count: d.cart_count, orders: d.orders, gmv: d.gmv,
          impressions: d.impressions, clicks: d.clicks, cart_direct: null, orders_direct: null });
      }
    }
    return { ...stamp(state), rows };
  },
  async collectChannelHourly(options = {}) {
    const state = open();
    const date = options.date ?? state.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > state.date) throw new Error("日期格式不对，或者晚于今天");
    return { ...stamp(state), biz_date: date, rows: channelHours(state, date, date === state.date ? shanghai().hours : 24), requests: 5 };
  },
  async collectShop() {
    const state = open();
    const promo = state.plans.map(p => planRow(p, state.date));
    const promoGmv = promo.reduce((s, r) => s + r.gmv, 0);
    const pay = round(promoGmv * 1.6); // 假设推广成交占全店六成多
    const cart = Math.round(promo.reduce((s, r) => s + r.cart_count, 0) * 1.4);
    // 分时：今天到当前小时、昨天全天，每个整点是当天到这个小时为止的累计值。今天最后一个小时等于上面的实时合计。
    const now = shanghai().hours, yesterday = shiftDate(state.date, -1);
    const yPay = round(state.plans.reduce((s, p) => s + historyDay(p, yesterday).gmv, 0) * 1.6);
    const yCart = Math.round(state.plans.reduce((s, p) => s + historyDay(p, yesterday).cart_count, 0) * 1.4);
    const hours = (total, cartTotal, upto) => {
      const last = Math.min(23, Math.floor(upto)), weights = [];
      for (let h = 0; h <= last; h++) weights.push(curve(h) * Math.min(1, upto - h));
      const all = weights.reduce((s, w) => s + w, 0) || 1;
      let acc = 0;
      return weights.map((w, hour) => { acc += w; const k = hour === last ? 1 : acc / all;
        return { hour, pay_amount: round(total * k), net_pay_amount: round(total * 0.88 * k), cart_users: Math.round(cartTotal * k) }; });
    };
    return {
      ...stamp(state), statistic_time: new Date().toISOString(),
      pay_amount: pay, net_pay_amount: round(pay * 0.88), cart_users: cart,
      hourly: { statistic_time: new Date().toISOString(), days: [
        { biz_date: state.date, rows: hours(pay, cart, now) }, { biz_date: yesterday, rows: hours(yPay, yCart, 24) }] },
    };
  },
  async execute(actions) {
    const state = open();
    const out = [];
    for (const action of actions) {
      const { plan, unit, current } = currentOf(state, action);
      if (!plan || (action.type.endsWith("_unit") && !unit)) {
        out.push(receipt(action, { outcome: "failed", code: "PLATFORM_REJECTED", message: "找不到这个计划或单元" }));
        continue;
      }
      if (unit?.status === "deleted") {
        out.push(receipt(action, { outcome: "failed", code: "UNIT_DELETED", message: "这个单元已经删除，平台上已经没有它，不能对它执行动作", before: "deleted" }));
        continue;
      }
      if (plan.period && !action.type.endsWith("_unit")) {
        out.push(receipt(action, { outcome: "failed", code: "PLATFORM_REJECTED", message: "周期预算计划没有日预算，也不能在计划上开关，只能开关它的单元", before: current }));
        continue;
      }
      const stop = check({ ...action, channel: plan.channel, min_budget: minBudgetOf(plan) ?? undefined }, current, state.config, state.daily_increase.used);
      if (stop) { out.push(receipt(action, { ...stop, before: current })); continue; }
      // 提交
      if (action.type === "set_budget") {
        if (action.target > current) state.daily_increase.used = round(state.daily_increase.used + action.target - current);
        plan.budget = round(action.target);
      } else if (action.type.endsWith("_plan")) plan.status = action.target;
      else unit.status = action.target;
      save(state);
      // 独立回读：重新从存储里读一次，而不是相信刚才写的变量
      const after = currentOf(open(), action).current;
      const same = after === action.target;
      out.push(receipt(action, {
        outcome: same ? "confirmed" : "uncertain", code: same ? "OK" : "READBACK_MISMATCH",
        message: same ? "已生效，回读一致" : `回读到 ${after}，和目标 ${action.target} 不一致`,
        before: current, after, readback_at: new Date().toISOString(),
      }));
    }
    return out;
  },
  async recheck(actions) {
    const state = open();
    return actions.map(action => {
      const { current } = currentOf(state, action);
      const same = current === action.target;
      return receipt(action, {
        outcome: same ? "confirmed" : "failed", code: same ? "OK" : "READBACK_MISMATCH",
        message: same ? "回读一致，动作已生效" : `回读到 ${current}，动作没有生效`,
        after: current, readback_at: new Date().toISOString(),
      });
    });
  },
  async getConfig() { return open().config; },
  async setConfig(patch) {
    const state = open();
    state.config = mergeConfig(state.config, patch);
    save(state);
    return state.config;
  },
};
