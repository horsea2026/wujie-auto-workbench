// 页面通用组件。每个页面由 PageHeader + 若干 Panel 组成，卡片、徽标、表格、按钮都从这里取，不在页面里自造样式。
// 用法和规则见 docs/界面规范.md。
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, CircleCheck, Columns3, Eraser, GripVertical, Inbox, Info, RotateCcw, Search, TriangleAlert, X } from "lucide-react";
import { api } from "./api";

// ---------- 读数据 ----------

/** 读取一个接口，返回数据、加载和出错状态，以及手动刷新。path 为 null 时不请求。 */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const reload = useCallback(() => {
    if (!path) return;
    setLoading(true);
    api<T>(path).then(d => { setData(d); setError(""); }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, loading, reload };
}

/** 把一个页面状态（页签、筛选）放进地址栏，别的页面才能带着条件跳过来，刷新也不丢。 */
export function useQueryState(key: string, fallback = ""): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback((value: string) => {
    // 从地址栏现读，而不是用上一次渲染的值：同一次点击里连改几个条件（切层级同时清筛选）才不会互相覆盖。
    const next = new URLSearchParams(window.location.search);
    if (!value || value === fallback) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  }, [key, fallback, setParams]);
  return [params.get(key) ?? fallback, set];
}

// ---------- 外壳共享的连接器状态 ----------

export interface ConnectorStatus {
  mode: "demo" | "live"; ok: boolean; code: string; message?: string;
  shop: { name: string; member_id: string } | null;
  license: { valid: boolean; expires_at: string | null };
  config: { test_mode: { enabled: boolean; plan_ids: string[] }; limits: { max_plan_budget: number; max_single_increase: number; max_daily_increase_total: number }; pacing: { start_jitter_max_s: number; page_wait_max_s: number } };
  daily_increase_used: number;
  /** 连接器版本号和课程方的提醒（例如“这个版本即将停用，请在某天前更新”），只在真实店铺模式下有。 */
  connector_version?: string | null; connector_notice?: string | null;
}
export const StatusContext = createContext<{ status: ConnectorStatus | null; error: string; reload: () => void }>({ status: null, error: "", reload: () => {} });
/** 店铺、授权、测试模式、安全上限。改了设置后调用 reload，外壳上的徽标会一起更新。 */
export const useStatus = () => useContext(StatusContext);

// ---------- 隐私模式 ----------
// 现场演示或截图时用：打开后店铺名、店铺账户 ID、单元名、商品名、商品 ID 显示成 *，复制和点击跳转照常（复制到的是真实值）。
// 开关存在这台电脑的浏览器里，由“设置 → 测试与安全”里的开关控制。

const PRIVACY_KEY = "wujie-privacy";
export const PrivacyContext = createContext<{ on: boolean; set: (on: boolean) => void }>({ on: false, set: () => {} });
export const usePrivacy = () => useContext(PrivacyContext);
/** 外壳用：读写隐私模式开关。页面里用 usePrivacy()。 */
export function usePrivacyState() {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(PRIVACY_KEY) === "true"; } catch { return false; } });
  const set = useCallback((next: boolean) => { setOn(next); try { localStorage.setItem(PRIVACY_KEY, String(next)); } catch { /* 存不了只影响下次打开 */ } }, []);
  return { on, set };
}
/** 把文字和数字都换成 *，空格和标点保留，长度不变。 */
export const mask = (text: string) => text.replace(/[\p{L}\p{N}]/gu, "*");
/** 敏感文字：店铺名、店铺账户 ID、单元名、商品名、商品 ID 一律包在它里面，隐私模式开着时显示成 *。 */
export function Private({ children }: { children: string | number | null | undefined }) {
  const { on } = usePrivacy();
  if (children == null || children === "") return <>—</>;
  return <>{on ? mask(String(children)) : children}</>;
}

// ---------- 页面骨架 ----------

/** 页头：标题 + 一行灰字说明（口径、更新时间、运行时点），右侧放至多两三个操作。 */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div><h1 className="page-title">{title}</h1>{description && <p className="page-desc">{description}</p>}</div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/** 面板：白底圆角卡片。flush 表示内容（通常是表格）贴边，不加内边距。 */
export function Panel({ title, description, actions, children, foot, flush = false, id }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; foot?: ReactNode; flush?: boolean; id?: string }) {
  return (
    <section className="panel" id={id}>
      {(title || actions) && (
        <div className="panel-head">
          <div>{title && <h2 className="panel-title">{title}</h2>}{description && <p className="panel-desc">{description}</p>}</div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      {flush ? children : <div className="panel-body">{children}</div>}
      {foot && <div className="panel-foot">{foot}</div>}
    </section>
  );
}

type Tone = "normal" | "neutral" | "warning" | "urgent" | "info";
/** 徽标。状态类（投放中、已暂停、已生效）加 dot，扫一列时靠圆点颜色就能分辨；给了 to 就是可点的跳转。 */
export function Badge({ tone = "neutral", dot = false, children, title, to }: { tone?: Tone; dot?: boolean; children: ReactNode; title?: string; to?: string }) {
  const cls = `badge badge-${tone}${dot ? " badge-dot" : ""}`;
  return to ? <Link className={cls} title={title} to={to}>{children}</Link> : <span className={cls} title={title}>{children}</span>;
}

type Variant = "outline" | "primary" | "ghost" | "soft" | "danger" | "ghost-danger";
/** 按钮。primary 每页至多一个主操作；outline 常规；ghost 用在工具条和行内；danger 只给不可恢复的操作。 */
export function Button({ variant = "outline", size = "md", icon = false, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "sm"; icon?: boolean }) {
  return <button type="button" className={`btn${variant === "outline" ? "" : ` btn-${variant}`}${size === "sm" ? " btn-sm" : ""}${icon ? " btn-icon" : ""} ${className}`} {...props} />;
}

export interface Goal { label: string; current: ReactNode; target: ReactNode; state: "ok" | "bad" | "unknown"; formula?: string }
/**
 * 两个全局目标的紧凑条：一行放下“是否允许加预算 + 两个目标的当前值、目标值、是否达成 + 修改目标”。
 * 总览和自动预算页都用它，两处显示和操作完全一样；不要另做卡片、进度条或分两行的版本。
 * reason 只在不允许加预算或数据不可用时给，一句话。
 */
export function GoalStrip({ allow, reason, goals, onEdit }: { allow: boolean | null; reason?: ReactNode; goals: Goal[]; onEdit?: () => void }) {
  const tone = { ok: "normal", bad: "urgent", unknown: "neutral" } as const, word = { ok: "已达成", bad: "未达成", unknown: "数据不可用" };
  return (
    <section className="panel goal-strip" aria-label="两个全局目标">
      <div className="goal-head">
        <h2 className="panel-title">两个全局目标</h2>
        <Badge dot tone={allow === null ? "neutral" : allow ? "normal" : "urgent"}>{allow === null ? "暂无法判断" : allow ? "允许加预算" : "禁止加预算"}</Badge>
      </div>
      {goals.map(goal => (
        <div className="goal-item" key={goal.label} title={goal.formula}>
          <span className="goal-label">{goal.label}</span>
          <b className={goal.state === "ok" ? "text-good" : goal.state === "bad" ? "text-bad" : undefined}>{goal.current}</b>
          <span className="goal-target">目标 {goal.target}</span>
          <Badge tone={tone[goal.state]}>{word[goal.state]}</Badge>
        </div>
      ))}
      {reason && <span className="goal-reason">{reason}</span>}
      {onEdit && <Button size="sm" className="goal-edit" onClick={onEdit}>修改目标</Button>}
    </section>
  );
}

/** 指标卡：小标签 / 最大号数值 / 一行参照。给了 to 整张卡可点。 */
export function StatCard({ label, value, reference, tone = "neutral", extra, to }: { label: string; value: ReactNode; reference?: ReactNode; tone?: "good" | "bad" | "neutral"; extra?: ReactNode; to?: string }) {
  const body = (<>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    {(reference || extra) && <div className="stat-foot">{reference && <span className={`delta${tone === "good" ? " text-good" : tone === "bad" ? " text-bad" : ""}`}>{reference}</span>}{extra}</div>}
  </>);
  return to ? <Link className="stat-card" to={to}>{body}</Link> : <section className="stat-card">{body}</section>;
}

/** 分段切换：视图、对象、渠道、天数这类“几选一”。 */
export function Segmented({ value, options, onChange, label }: { value: string; options: { value: string; label: string; count?: number }[]; onChange: (value: string) => void; label?: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(o => <button key={o.value} type="button" className="segmented-item" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}{o.count != null && <small>{o.count}</small>}</button>)}
    </div>
  );
}

/** 下划线页签：页内分区导航（规则 / 试算 / 屏蔽名单）。和分段切换不混用。 */
export function Tabs({ value, tabs, onChange }: { value: string; tabs: { value: string; label: string; badge?: ReactNode }[]; onChange: (value: string) => void }) {
  return (
    <div className="tab-list" role="tablist">
      {tabs.map(t => <button key={t.value} type="button" role="tab" className="tab-item" aria-selected={value === t.value} onClick={() => onChange(t.value)}>{t.label}{t.badge}</button>)}
    </div>
  );
}

const CALLOUT_ICON = { info: Info, warning: TriangleAlert, urgent: TriangleAlert, success: CircleCheck };
/** 提示条：需要读一句话的提示（试算说明、保存结果、数据不完整）。 */
export function Callout({ tone = "info", title, children, action }: { tone?: keyof typeof CALLOUT_ICON; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const Icon = CALLOUT_ICON[tone];
  return <div className={`callout${tone === "info" ? "" : ` callout-${tone}`}`}><Icon size={16} aria-hidden /><div>{title && <b>{title} </b>}{children}</div>{action}</div>;
}

/** 空状态：写清“为什么空 + 下一步”。 */
export function EmptyState({ title = "暂无数据", description, action, icon }: { title?: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon ?? <Inbox size={20} aria-hidden />}</span>
      <p className="empty-title">{title}</p>
      {description && <p className="empty-desc">{description}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

/** 加载中 / 出错 / 空数据三种状态；有内容时返回 null。 */
export function State({ error, loading, empty, emptyTitle, emptyText, action, retry }: { error: string; loading: boolean; empty: boolean; emptyTitle?: string; emptyText?: ReactNode; action?: ReactNode; retry?: () => void }) {
  if (error) return <EmptyState icon={<TriangleAlert size={20} aria-hidden />} title="读取失败" description={error} action={retry && <Button onClick={retry}>重试</Button>} />;
  if (loading && empty) return <div className="panel-body stack" aria-busy="true"><div className="skeleton" style={{ width: "40%" }} /><div className="skeleton" /><div className="skeleton" style={{ width: "70%" }} /></div>;
  if (empty) return <EmptyState title={emptyTitle} description={emptyText ?? "还没有数据。先到“设置 → 店铺与连接”采集一轮。"} action={action} />;
  return null;
}

/** 表单项：标签在上、控件居中、说明或错误在下。 */
export function Field({ label, hint, error, children }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}</label>;
}

/** 一行表单：几个 Field 并排，按钮放在 actions 里。按钮会和输入框（不是和标签、说明文字）上下对齐。
 *  “几个输入框 + 一个保存按钮”一律用它，不要自己用 div 排。 */
export function FormRow({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return <div className="form-row">{children}{actions && <div className="form-row-actions">{actions}</div>}</div>;
}

/** 设置清单：每行左边是名称和说明，右边是状态、开关和操作，各行的开关和按钮上下对齐。定时任务、各类“启用 / 关闭”清单用它。
 *  长文字（例如“跟随哪些任务”）写进 note，显示在左边说明的下面，不要放到右边。 */
export function SettingList({ children }: { children: ReactNode }) {
  return <div className="setting-list">{children}</div>;
}
export function SettingRow({ title, description, note, control, actions }: { title: ReactNode; description?: ReactNode; note?: ReactNode; control?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-main"><p className="list-title">{title}</p>{description && <p className="list-desc">{description}</p>}{note && <p className="list-desc">{note}</p>}</div>
      <div className="setting-control">{control}</div>
      <div className="setting-actions">{actions}</div>
    </div>
  );
}

/** 开关：布尔设置一律用它，旁边写清开和关各意味着什么。 */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return <label className="inline-field" style={{ cursor: "pointer" }}><input type="checkbox" className="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />{label}</label>;
}

export function SearchInput({ value, onChange, placeholder = "搜索名称或编号" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <span className="search"><Search size={16} aria-hidden /><input type="search" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></span>;
}

/** 已生效的筛选条件，点叉取消。从别的页面带条件跳过来时，用它告诉用户“现在只看什么”。 */
export function Chip({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return <span className="chip">{children}<button type="button" aria-label="取消这个筛选" onClick={onClear}><X size={12} aria-hidden /></button></span>;
}

/** 弹窗。size：md（默认，560）只放几个表单项；lg（880）放 6 列以内的表格；xl（1120）放更宽的表格。弹窗里的表格不能出现横向滚动条，出现了就换大一号。 */
export function Modal({ title, children, onClose, footer, size = "md" }: { title: string; children: ReactNode; onClose: () => void; footer?: ReactNode; size?: "md" | "lg" | "xl" }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-mask" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2 className="panel-title">{title}</h2><Button variant="ghost" size="sm" icon aria-label="关闭" onClick={onClose}><X size={16} aria-hidden /></Button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- 表格 ----------

export interface Column<T> {
  key: string; title: ReactNode; num?: boolean; className?: string;
  render?: (row: T) => ReactNode;
  /** 排序用的值；不给就用 row[key]。sortable 设为 false 的列（操作列）不能排序。 */
  value?: (row: T) => number | string | null | undefined;
  sortable?: boolean;
  /** 表尾合计行里这一列显示什么。 */
  footer?: ReactNode;
}

/** 可排序表格：点表头排序，空值永远排最后；数值列右对齐；onRow 让整行可点。 */
export function DataTable<T extends Record<string, any>>({ rows, columns, rowKey, onRow, maxHeight, defaultSort }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; onRow?: (row: T) => void; maxHeight?: number | string; defaultSort?: { key: string; desc: boolean } }) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(defaultSort ?? null);
  const col = sort && columns.find(c => c.key === sort.key);
  const sorted = col ? [...rows].sort((a, b) => {
    const x = col.value ? col.value(a) : a[col.key], y = col.value ? col.value(b) : b[col.key];
    if (x == null) return 1; if (y == null) return -1;
    return (x > y ? 1 : x < y ? -1 : 0) * (sort!.desc ? -1 : 1);
  }) : rows;
  const hasFooter = columns.some(c => c.footer != null);
  return (
    <div className="table-scroll" style={maxHeight ? { maxHeight } : undefined}>
      <table className="data-table">
        <thead><tr>{columns.map(c => {
          const active = sort?.key === c.key;
          return (
            <th key={c.key} className={c.num ? "num" : undefined} aria-sort={active ? (sort!.desc ? "descending" : "ascending") : undefined}>
              {c.sortable === false || !c.title ? c.title : (
                <button type="button" className="sort-button" onClick={() => setSort(s => ({ key: c.key, desc: s?.key === c.key ? !s.desc : true }))}>
                  {c.title}{active ? (sort!.desc ? <ArrowDown size={13} aria-hidden /> : <ArrowUp size={13} aria-hidden />) : <ArrowUpDown size={13} aria-hidden />}
                </button>)}
            </th>);
        })}</tr></thead>
        <tbody>{sorted.map(row => (
          <tr key={rowKey(row)} className={onRow ? "row-clickable" : undefined} onClick={onRow ? () => onRow(row) : undefined}>
            {columns.map(c => <td key={c.key} className={[c.num && "num", c.className].filter(Boolean).join(" ") || undefined}>{c.render ? c.render(row) : row[c.key] ?? "—"}</td>)}
          </tr>))}</tbody>
        {hasFooter && <tfoot><tr>{columns.map(c => <td key={c.key} className={c.num ? "num" : undefined}>{c.footer}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

// ---------- 列设置 ----------

export interface ColumnChoice { id: string; label: string }

/** 记住用户选了哪些可选列、按什么顺序排。存在这台电脑的浏览器里，每张表用自己的 storageKey。 */
export function useColumnChoice(storageKey: string, options: ColumnChoice[], defaults: string[]): [string[], (ids: string[]) => void] {
  const known = (ids: unknown) => (Array.isArray(ids) ? ids.filter(id => options.some(o => o.id === id)) : null);
  const read = () => { try { return known(JSON.parse(localStorage.getItem(storageKey) ?? "null")) ?? defaults; } catch { return defaults; } };
  const [selected, setSelected] = useState<string[]>(read);
  useEffect(() => setSelected(read()), [storageKey]);
  const save = (ids: string[]) => { setSelected(ids); try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* 存不了只影响下次打开 */ } };
  return [selected, save];
}

/**
 * 列设置：左边勾选要显示的指标，右边是已选的，按住拖动（或聚焦后按上下方向键）调整先后；点“保存”才生效。
 * fixed 是固定显示、不能隐藏也不能挪的列，只用来提示。
 */
export function ColumnSettings({ options, selected, defaults, fixed, onSave }: { options: ColumnChoice[]; selected: string[]; defaults: string[]; fixed: string[]; onSave: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(selected);
  const [dragging, setDragging] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setDragging(undefined); };
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const label = (id: string) => options.find(o => o.id === id)?.label ?? id;
  const toggle = (id: string) => setDraft(d => (d.includes(id) ? d.filter(x => x !== id) : [...d, id]));
  const move = (id: string, to: number) => setDraft(d => { const rest = d.filter(x => x !== id); rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id); return rest; });
  const changed = draft.join() !== selected.join();
  return (
    <div className="menu" ref={box}>
      <Button variant={open ? "soft" : "outline"} aria-expanded={open} onClick={() => { setDraft(selected); setOpen(!open); }}><Columns3 size={14} aria-hidden />列设置</Button>
      {open && (
        <div className="colset" role="dialog" aria-label="列设置">
          <div className="colset-grid">
            <fieldset>
              <legend>可选指标</legend>
              <div className="colset-options">{options.map(o => <label key={o.id}><input type="checkbox" checked={draft.includes(o.id)} onChange={() => toggle(o.id)} />{o.label}</label>)}</div>
              {fixed.length > 0 && <p className="small muted" style={{ marginTop: 12 }}>固定显示：{fixed.join("、")}</p>}
            </fieldset>
            <section className="colset-selected" aria-label="已选指标">
              <header><span className="strong">已选择：{draft.length}</span>
                <span><Button variant="ghost" size="sm" icon title="恢复默认" aria-label="恢复默认" onClick={() => setDraft(defaults)}><RotateCcw size={15} aria-hidden /></Button>
                  <Button variant="ghost" size="sm" icon title="清空" aria-label="清空" onClick={() => setDraft([])}><Eraser size={15} aria-hidden /></Button></span></header>
              {draft.length ? <ul>{draft.map((id, index) => (
                // 用指针事件而不是原生拖放：拖过哪一项就挪到哪一项的位置，松手前就能看到结果。
                <li key={id} data-column={id} className={dragging === id ? "dragging" : undefined}
                  onPointerDown={e => { if ((e.target as HTMLElement).closest("[data-remove]")) return; e.currentTarget.setPointerCapture?.(e.pointerId); setDragging(id); }}
                  onPointerMove={e => {
                    if (!dragging) return;
                    const over = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-column]")?.dataset.column;
                    if (over && over !== dragging) move(dragging, draft.indexOf(over));
                  }}
                  onPointerUp={() => setDragging(undefined)} onPointerCancel={() => setDragging(undefined)}>
                  <button type="button" className="grip" aria-label={`调整“${label(id)}”的位置，按上下方向键移动`}
                    onKeyDown={e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); move(id, index + (e.key === "ArrowUp" ? -1 : 1)); } }}><GripVertical size={15} aria-hidden /></button>
                  <span>{label(id)}</span>
                  <button type="button" data-remove className="grip" aria-label={`移除${label(id)}`} onClick={() => toggle(id)}><X size={14} aria-hidden /></button>
                </li>))}</ul> : <p className="small muted" style={{ padding: "24px 0", textAlign: "center" }}>没有选择指标，表格只显示固定列。</p>}
            </section>
          </div>
          <div className="colset-foot"><Button onClick={close}>取消</Button><Button variant="primary" disabled={!changed} onClick={() => { onSave(draft); close(); }}>{changed ? "保存" : "未修改"}</Button></div>
        </div>)}
    </div>
  );
}

/** 表格里的“名称 + 灰色副信息”（计划名 + 计划 ID、单元名 + 所属计划）。 */
/** 名称单元格：最宽 15 个汉字，超出用省略号，鼠标放上去显示完整名称。所有表格里的计划名、单元名、商品名都用它。 */
/** 单元名、商品名加 sensitive：隐私模式开着时名称显示成 *，悬停也不露出原文。name 不是纯文字（比如包了链接）时，里面的文字自己用 Private 包。 */
export function NameCell({ name, sub, title, sensitive = false }: { name: ReactNode; sub?: ReactNode; title?: string; sensitive?: boolean }) {
  const hide = usePrivacy().on && sensitive;
  const full = title ?? (typeof name === "string" ? name : undefined);
  return <>
    <span className="name-clip" title={hide ? undefined : full}>{hide && typeof name === "string" ? mask(name) : name}</span>
    {sub && <span className="sub">{sub}</span>}
  </>;
}
/** 编号：点一下复制到剪贴板，旁边短暂显示“已复制”。放在可点的行里也不会触发整行点击。商品 ID、店铺账户 ID 加 sensitive：隐私模式下显示成 *，复制到的仍是真实编号。 */
export function CopyId({ value, sensitive = false }: { value: string; sensitive?: boolean }) {
  const hide = usePrivacy().on && sensitive;
  const [copied, setCopied] = useState(false);
  const copy = async (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(value); }
    catch {
      // 不是 https 或 localhost 时浏览器不给剪贴板权限，退回老办法
      const area = document.createElement("textarea");
      area.value = value; area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select(); document.execCommand("copy"); area.remove();
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 1200);
  };
  return <button type="button" className="copy-id" title="点击复制" aria-label={hide ? "复制编号" : `复制 ${value}`} onClick={copy}>{hide ? mask(value) : value}{copied && <span className="copy-tip">已复制</span>}</button>;
}

/** 行内操作不触发整行点击。 */
export const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

// ---------- 通用显示 ----------

export const CHANNEL: Record<string, string> = { keyword: "关键词", audience: "人群", video: "超级短视频", site: "货品全站", live: "超级直播" };
export const StatusBadge = ({ status }: { status: string }) => <Badge dot tone={status === "start" ? "normal" : "neutral"}>{status === "start" ? "投放中" : "已暂停"}</Badge>;
/** ISO 时间 → 北京时间 “12-01 22:32”。 */
export const time = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString().slice(5, 16).replace("T", " ") : "—");
