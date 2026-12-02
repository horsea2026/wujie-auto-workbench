// 总览（底座版）：只有接入状态。经营数据、全局目标、执行记录由后续模块逐步加进来。
import { Link } from "react-router-dom";
import { money } from "../api";
import { Callout, EmptyState, PageHeader, Panel, StatCard, useStatus } from "../ui";

export function Overview() {
  const { status, error } = useStatus();
  if (error) return <><PageHeader title="总览" /><Callout tone="urgent" title="连接器不可用。">{error}</Callout></>;
  if (!status) return <><PageHeader title="总览" description="正在读取连接器状态…" /></>;
  const { test_mode: test, limits } = status.config;
  return (
    <>
      <PageHeader title="总览" description={status.mode === "demo" ? "当前是演示店铺，数据是虚构的，可以放心操作。" : `已连接真实店铺 · 账户 ID ${status.shop?.member_id ?? "—"}`} />
      <section className="stat-grid" aria-label="接入状态">
        <StatCard to="/settings" label="店铺连接" value={status.shop?.name ?? "未连接"} reference={status.mode === "demo" ? "演示店铺" : "真实店铺"} />
        <StatCard to="/settings" label="授权" value={status.license.valid ? "有效" : "无效"} tone={status.license.valid ? "good" : "bad"} reference={status.license.expires_at ? `有效期至 ${status.license.expires_at}` : "演示模式不需要授权"} />
        <StatCard to="/settings" label="测试模式" value={test.enabled ? "已开启" : "已关闭"} tone={test.enabled ? "good" : "bad"} reference={test.enabled ? `只对 ${test.plan_ids.length} 条测试计划执行动作` : "动作对全店生效"} />
        <StatCard to="/settings" label="今日已加预算" value={money(status.daily_increase_used)} reference={`每日上限 ${money(limits.max_daily_increase_total)}`} />
      </section>
      <Panel title="经营数据">
        <EmptyState title="还没有搭建数据模块" description="按课程文档用 Codex 搭好“推广数据”和“总览”后，这里会显示两个全局目标、各渠道数据和执行记录。" action={<Link className="link" to="/settings">先去设置里确认店铺连接</Link>} />
      </Panel>
    </>
  );
}
