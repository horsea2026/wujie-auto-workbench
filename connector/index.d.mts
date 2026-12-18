// 连接器接口定义。工作台的所有采数和后台操作都只通过这里。
// 金额单位：元，保留两位小数。null 表示“没采到”，不能当成 0。

/**
 * 渠道：关键词推广、人群推广、超级短视频、货品全站推广。这四个渠道能采计划和单元，也能执行动作。
 * "live"（超级直播）只会出现在历史日报里，不采它的计划，也不能对它执行动作。
 */
export type Channel = "keyword" | "audience" | "video" | "site" | "live";
/** 能采计划、单元并执行动作的四个渠道。 */
export type ActionChannel = "keyword" | "audience" | "video" | "site";
export type Status = "start" | "pause";

export interface PlanRow {
  channel: Channel;
  plan_id: string;
  plan_name: string;
  /** 平台场景名，例如“关键词推广-自定义”。 */
  scene_name: string | null;
  status: Status;
  /** 日预算；不限预算时为 null。 */
  budget: number | null;
  /**
   * 以下均为当天累计，来自平台实时报表的“末次点击归因”口径（单元的这些数字来自单元列表）。
   * 今天还没有数据的计划，各项是 0。
   */
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  cart_count: number | null;
  /** 加购成本 = 花费 / 加购数；加购数为 0 时为 null。 */
  cart_cost: number | null;
  orders: number | null;
  gmv: number | null;
  /** 投产比 = 成交金额 / 花费；花费为 0 时为 null。 */
  roi: number | null;
  cpc: number | null;
  /** 直接购物车数、直接成交笔数：点了广告的这个商品本身带来的加购和成交。 */
  cart_direct: number | null;
  orders_direct: number | null;
  /** 直接成交金额（元）：点了广告的这个商品本身带来的成交金额。平台这一轮没给时为 null。 */
  gmv_direct: number | null;
  /** 直接投产比 = 直接成交金额 / 花费；花费为 0 或直接成交金额缺失时为 null。 */
  roi_direct: number | null;
  /** 货品全站的计划类型："shop" 全店托管、"group" 全店分组、"item" 商品计划；其他渠道为 null。 */
  site_mode: "shop" | "group" | "item" | null;
  /** 平台最低日预算（元）：超级短视频计划、货品全站的全店分组计划是 100；其余为 null。 */
  min_budget: number | null;
  /**
   * 预算类型："daily" 是普通的每日预算；"period" 是周期预算计划（人群超市、流量金卡）。
   * 周期预算计划没有日预算（budget 为 null），不能改日预算，也不能在计划上开关：
   * 关掉计划里全部单元就是关计划，开任意一个单元就是开计划。它的 status 是按单元推算的。
   */
  budget_type: "daily" | "period";
  /** 周期总预算（元）和投放起止日；普通计划、长期投放的周期预算计划为 null。 */
  period_budget: number | null;
  period_start: string | null;
  period_end: string | null;
  /** 周期预算计划下全部单元和开关状态；普通计划为 null，平台没带全时也为 null（这时不要对它执行开关）。 */
  period_units: { unit_id: string; status: "start" | "pause" }[] | null;
}

/**
 * 今天有花费的一个单元。指标来自按单元的实时报表（末次点击归因），和计划同口径。
 * status 为 "deleted" 的是已删除单元：平台单元列表里已经没有它，只有当天删除前的花费；不能对它执行动作，item_id、item_name 为 null。
 */
export interface UnitRow extends Omit<PlanRow, "budget" | "plan_name" | "scene_name" | "site_mode" | "min_budget" | "status" | "budget_type" | "period_budget" | "period_start" | "period_end" | "period_units"> {
  status: "start" | "pause" | "deleted";
  unit_id: string;
  unit_name: string;
  item_id: string | null;
  item_name: string | null;
}

/** 全量读法带回的完整单元清单里的一项：只有身份信息，没有指标。 */
export interface UnitIdentity {
  channel: ActionChannel;
  plan_id: string;
  unit_id: string;
  unit_name: string;
  status: "start" | "pause";
  item_id: string | null;
  item_name: string | null;
}

/** 单元采集里每个渠道的小结。complete 为 false 表示这个渠道的单元报表没取全，rows 里它的指标是单元列表的数（成交偏高）。 */
export interface UnitChannelSummary {
  channel: ActionChannel;
  complete: boolean;
  units: number;
  spend: number;
}

export interface UnitCollection {
  collected_at: string;
  biz_date: string;
  /** 今天有花费的单元，按花费从高到低。两种读法得到的 rows 相同。 */
  rows: UnitRow[];
  channels: UnitChannelSummary[];
  /** 这次用的读法。 */
  scope: "spent" | "all";
  /** 只有 scope 为 "all" 时才有：关键词、人群全部单元的清单（含没花钱的）。 */
  all_units?: UnitIdentity[];
  requests: number | null;
}

export interface ItemRow {
  item_id: string;
  item_name: string;
  channel: Channel;
  biz_date: string;
  spend: number | null;
  cart_count: number | null;
  orders: number | null;
  gmv: number | null;
  impressions: number | null;
  clicks: number | null;
  cart_direct: number | null;
  orders_direct: number | null;
}

export interface ChannelRow {
  channel: Channel;
  spend: number | null;
  cart_count: number | null;
  cart_cost: number | null;
  gmv: number | null;
  roi: number | null;
}

export interface DailyReportRow {
  biz_date: string;
  channel: Channel;
  plan_id: string;
  plan_name: string | null;
  unit_id: string;
  unit_name: string | null;
  /** 单元推的商品；个别单元没有商品时为 null。 */
  item_id: string | null;
  item_name: string | null;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  cart_count: number | null;
  cart_direct: number | null;
  orders: number | null;
  orders_direct: number | null;
  gmv: number | null;
  /** 直接成交金额（元）；导出的报表里没有这一列时为 null。 */
  gmv_direct: number | null;
}

export interface PlanDailyRow {
  biz_date: string;
  channel: Channel;
  plan_id: string;
  /** 当时的计划名；已删除的计划也有。 */
  plan_name: string | null;
  spend: number | null;
  cart_count: number | null;
  orders: number | null;
  gmv: number | null;
  impressions: number | null;
  clicks: number | null;
  /** 计划日报里平台不给“直接”两项，恒为 null。 */
  cart_direct: null;
  orders_direct: null;
}

export interface ChannelHourRow {
  /** 渠道；另有 "account"（账户整体，各渠道相加）。更早日期的旧查法还可能返回 "star"（店铺直达）。 */
  channel: Channel | "star" | "account";
  /** 0–23，表示这一个小时内发生的量，不是累计。 */
  hour: number;
  spend: number | null;
  cart_count: number | null;
  gmv: number | null;
}

export interface ShopRealtime {
  /** 生意参谋页面显示的统计时间。 */
  statistic_time: string;
  pay_amount: number | null;
  /** 净支付金额（去掉退款）。 */
  net_pay_amount: number | null;
  cart_users: number | null;
}

/** 店铺分时里一个整点的数：都是当天从 0 点到这个小时结束的**累计值**，不是这一个小时内的量。 */
export interface ShopHourRow {
  /** 0–23。 */
  hour: number;
  pay_amount: number | null;
  net_pay_amount: number | null;
  cart_users: number | null;
}

/** 店铺分时：今天（到当前小时，当前小时的数还在涨）和昨天（0–23 点）两天。 */
export interface ShopHourly {
  statistic_time: string;
  days: { biz_date: string; rows: ShopHourRow[] }[];
}

export interface Collected<T> {
  collected_at: string;
  /** 业务日，按北京时间。 */
  biz_date: string;
  rows: T[];
}

/** 计划、单元、渠道分时这三种采集另带 requests：这一次实际发给平台的请求数（演示店铺是模拟值；个别情况下拿不到时为 null）。 */
export type Counted<T> = Collected<T> & { requests: number | null };

export type ActionType = "set_budget" | "pause_plan" | "start_plan" | "pause_unit" | "start_unit";

export interface Action {
  /** 工作台生成的唯一编号，必须是 UUID（crypto.randomUUID()），同一个动作重试时不变。 */
  id: string;
  type: ActionType;
  channel: ActionChannel;
  plan_id: string;
  /** 只有单元动作需要。 */
  unit_id?: string;
  /** 工作台提交前看到的当前值：预算数字，或 "start" / "pause"。和平台实际不一致时不执行。 */
  expected_current: number | Status | null;
  /** 目标值：预算数字（整数元），或 "start" / "pause"。 */
  target: number | Status;
  /** "lower_only" 表示只允许调低预算（凌晨恢复用）。 */
  policy?: "lower_only";
  /** 写进执行记录的原因说明。 */
  reason?: string;
}

export type ReceiptOutcome =
  | "confirmed"   // 已提交，并且独立回读到的值等于目标值
  | "blocked"     // 没有提交：被测试模式、安全上限或前置检查拦下
  | "failed"      // 平台明确拒绝
  | "uncertain";  // 已提交但结果不明，只能用 recheck 再查，不能重发

export interface Receipt {
  id: string;
  outcome: ReceiptOutcome;
  /** OK / TEST_MODE_BLOCKED / LIMIT_EXCEEDED / CURRENT_CHANGED / LOWER_ONLY / SPEND_LIMIT / MIN_BUDGET / UNIT_DELETED / MIDNIGHT / PLATFORM_REJECTED / SUBMIT_UNKNOWN / READBACK_MISMATCH 等 */
  code: string;
  message: string;
  before: number | Status | null;
  /** 回读到的值。 */
  after: number | Status | null;
  readback_at: string | null;
}

export interface ConnectorConfig {
  test_mode: { enabled: boolean; plan_ids: string[] };
  limits: {
    /** 单计划日预算上限（元）。 */
    max_plan_budget: number;
    /** 单次加预算上限（元）。 */
    max_single_increase: number;
    /** 每日全店加预算总额上限（元）。 */
    max_daily_increase_total: number;
  };
  /** 采集节奏（秒）。 */
  pacing: {
    /** 定时轮次每次开始采数前随机等待的上限，从 1 秒起随机；可设 10 到 60，默认 30。这段等待由工作台的定时任务自己做。 */
    start_jitter_max_s: number;
    /** 同一渠道翻页之间随机等待的上限，从 0.5 秒起随机；可设 2 到 10，默认 5。连接器内部已按它等待。 */
    page_wait_max_s: number;
  };
}

export interface ConnectorStatus {
  mode: "demo" | "live";
  ok: boolean;
  /** ok 为 false 时的原因：LICENSE_INVALID / LOGIN_REQUIRED / EGO_MISSING 等。 */
  code: string;
  shop: { name: string; member_id: string } | null;
  license: { valid: boolean; expires_at: string | null };
  /** ok 为 false 时给人看的中文说明。 */
  message?: string;
  config: ConnectorConfig;
  /** 今天已经累计加了多少预算（元），用于对照每日上限。 */
  daily_increase_used: number;
  /** 连接器版本号，只在真实店铺模式下有；连接器文件被改动或不完整时为 null（这时 code 是 CONNECTOR_MODIFIED）。 */
  connector_version?: string | null;
  /** 课程方对当前连接器版本的提醒，例如“连接器 1.2.0 即将停用，请在 2027-01-10 前……更新”。没有提醒时为 null。只是提醒，不影响使用；建议原样显示在页面上。 */
  connector_notice?: string | null;
  /** 采集备用空间的状态，只在真实店铺模式下有。没开启时只有 enabled:false。 */
  standby?: {
    enabled: boolean;
    /** 备用实例的编号（ego 里的 Profile）。 */
    profile_id?: string;
    /** 备用空间能不能用：能打开，并且登录的是同一家店。 */
    ok?: boolean;
    code?: string;
    message?: string;
    /** 正在用备用空间采数时，到什么时候为止（ISO 时间）；没在用是 null。 */
    in_use_until?: string | null;
    /** 最近一次从主空间转到备用空间的时间和主空间的原因；工作台重启后清空。 */
    last_switch?: { at: string; main_code: string } | null;
    /** 最近一次备用空间也没做成的时间和原因；工作台重启后清空。 */
    last_standby_error?: { at: string; code: string } | null;
  };
  /** 掉线后自动登录的情况，只在真实店铺模式下有。 */
  auto_login?: {
    /** 有没有开启（connector/config.json 里的 auto_login.enabled）。 */
    enabled: boolean;
    /** 上一次没成功的原因要人到 ego 浏览器里处理（滑块、短信、密码等），处理好之前不再自动尝试。 */
    waiting_for_person: boolean;
    /** 最近一次自动登录的结果；还没试过是 null。 */
    last: {
      at: string;
      ok: boolean;
      code: string;
      /** 成功时是怎么恢复的：already 本来就登录着；entry 千牛首页直接进得去；saved 用浏览器已存密码登录。 */
      via?: string;
      /** 没成功时停在哪一步（固定的词）和对应的中文说明。 */
      stage?: string;
      stage_text?: string;
      /** 没成功时浏览器停在哪个页面：只有域名和路径。 */
      where?: string;
    } | null;
  };
}

export interface Connector {
  status(): Promise<ConnectorStatus>;
  /**
   * 计划：默认采四个渠道，channels 可以只选其中几个。
   * 状态、日预算、名称来自计划列表；当日指标来自实时报表的末次点击归因，一次请求覆盖所选渠道。
   */
  collectPlans(options?: { channels?: ActionChannel[] }): Promise<Counted<PlanRow> & { channels: ChannelRow[] }>;
  /** 单元：默认四个渠道，只返回今天有花费的单元；指标来自单元列表。 */
  /**
   * scope 默认 "spent"：只查今天有花费的计划的单元。"all" 是每天读一次的全量读法（关键词、人群不带计划读全部单元），另带回 all_units。
   */
  collectUnits(options?: { channels?: ActionChannel[]; plan_ids?: string[]; scope?: "spent" | "all" }): Promise<UnitCollection>;
  /**
   * 历史日报明细（推荐）：一次返回 日期 × 计划 × 单元 × 商品 的每一行，各渠道都在里面。含首尾两天，最多 30 天，不含今天。
   * 真实店铺是让平台生成一份报表再下载解析，不管店铺多大都只要几次请求，一般 20 秒左右。
   * 计划日报、单元日报、商品日报都用它按 plan_id、unit_id、item_id 汇总，不要再分别去采。
   * skipped 是报表里认不出渠道或格式不对、被跳过的行数。
   */
  collectDailyReport(options: { start: string; end: string }): Promise<{ collected_at: string; start: string; end: string; rows: DailyReportRow[]; skipped: number }>;
  /**
   * 平台昨日的离线报表是否已经出数。平台一般上午才出齐，没出时 collectDailyReport 拿不到昨天的行。
   * ready 为 true 表示昨天的账户合计和分时都已有数；spend 是昨日合计花费，hours 是昨日每小时花费，可以和自己存的昨日渠道分时对一下。
   */
  reportReady(): Promise<{ date: string; ready: boolean; spend: number | null; hours: { hour: number; spend: number | null }[] }>;
  /** （旧接口，请求次数多，保留备用）商品维度的历史推广数据，按天，最多 30 天，不含今天。 */
  collectItems(options: { start: string; end: string }): Promise<Collected<ItemRow>>;
  /** （旧接口，请求次数多，保留备用）计划历史日报，最多 15 天，不含今天。 */
  collectPlanDaily(options: { start: string; end: string }): Promise<Collected<PlanDailyRow>>;
  /**
   * 各渠道分时数据：每个渠道每小时一行（没有数据的渠道不返回），另有 account 行（各渠道相加）。
   * 不传 date 是今天到目前为止；传昨天返回昨天全天。今天和昨天都来自实时报表（末次点击归因），各只要一次请求。
   * 更早的日期（最多 30 天前）沿用旧查法，请求次数多，平时用不到。
   */
  collectChannelHourly(options?: { date?: string }): Promise<Counted<ChannelHourRow>>;
  /** 店铺实时合计；hourly 是今天和昨天每个整点的累计值，这一轮没读到时为 null。 */
  collectShop(): Promise<ShopRealtime & { collected_at: string; biz_date: string; hourly: ShopHourly | null }>;
  /** 执行动作：前置检查 → 提交 → 独立回读。按顺序逐个执行，返回每个动作的回执。 */
  execute(actions: Action[]): Promise<Receipt[]>;
  /** 只回读、不提交。用于处理 uncertain 的动作。 */
  recheck(actions: Action[]): Promise<Receipt[]>;
  getConfig(): Promise<ConnectorConfig>;
  setConfig(patch: Partial<ConnectorConfig>): Promise<ConnectorConfig>;
}

export const connector: Connector;
export const connectorMode: "demo" | "live";
