// 设置（底座版）：店铺与连接。测试模式、安全上限、计划分组、定时任务由后续模块加成新的页签。
import { money } from "../api";
import { Badge, Callout, CopyId, PageHeader, Panel, Private, Tabs, useQueryState, useStatus } from "../ui";

export function Settings() {
  const { status, error } = useStatus();
  const [tab, setTab] = useQueryState("tab", "shop");
  return (
    <>
      <PageHeader title="设置" description="店铺连接、授权和安全保护的状态。" />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "shop", label: "店铺与连接" }]} />
      {error && <Callout tone="urgent" title="连接器不可用。">{error}</Callout>}
      {status?.connector_notice && <Callout tone="warning" title="连接器需要更新。">{status.connector_notice}</Callout>}
      {status && (
        <div className="grid-2">
          <Panel title="店铺与授权">
            <dl className="kv-list">
              <div><dt>店铺</dt><dd>{status.shop ? <Private>{status.shop.name}</Private> : "未连接"}</dd></div>
              <div><dt>模式</dt><dd><Badge tone={status.mode === "demo" ? "warning" : "info"}>{status.mode === "demo" ? "演示店铺（虚构数据）" : "真实店铺"}</Badge></dd></div>
              <div><dt>店铺账户 ID</dt><dd>{status.mode === "demo" || !status.shop ? "—" : <CopyId sensitive value={status.shop.member_id} />}</dd></div>
              <div><dt>授权</dt><dd><Badge dot tone={status.license.valid ? "normal" : "urgent"}>{status.license.valid ? "有效" : "无效"}</Badge></dd></div>
              <div><dt>授权有效期</dt><dd>{status.license.expires_at ?? "演示模式不需要授权"}</dd></div>
              <div><dt>连接器版本</dt><dd>{status.connector_version ?? "—"}</dd></div>
            </dl>
          </Panel>
          <Panel title="安全保护" description="这两道保护由连接器执行，工作台只显示状态。">
            <dl className="kv-list">
              <div><dt>测试模式</dt><dd><Badge dot tone={status.config.test_mode.enabled ? "normal" : "urgent"}>{status.config.test_mode.enabled ? `已开启 · ${status.config.test_mode.plan_ids.length} 条测试计划` : "已关闭 · 对全店生效"}</Badge></dd></div>
              <div><dt>单计划日预算上限</dt><dd>{money(status.config.limits.max_plan_budget)}</dd></div>
              <div><dt>单次加预算上限</dt><dd>{money(status.config.limits.max_single_increase)}</dd></div>
              <div><dt>每日加预算总额</dt><dd>{money(status.daily_increase_used)} / {money(status.config.limits.max_daily_increase_total)}</dd></div>
            </dl>
          </Panel>
        </div>
      )}
    </>
  );
}
