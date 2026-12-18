// 外壳：左侧导航 + 顶部位置条 + 页面内容。连接器状态在这里读一次，通过 useStatus() 给所有页面用。
import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Activity, ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV } from "./nav";
import { api } from "./api";
import { Badge, Button, Private, PrivacyContext, StatusContext, usePrivacyState, type ConnectorStatus } from "./ui";

const SIDEBAR_KEY = "wujie-sidebar-hidden";

export function App() {
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => { api<ConnectorStatus>("/connector/status").then(s => { setStatus(s); setError(""); }).catch(e => setError(e.message)); }, []);
  useEffect(reload, [reload]);

  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(SIDEBAR_KEY) === "true"; } catch { return false; } });
  const toggle = () => { setHidden(!hidden); try { localStorage.setItem(SIDEBAR_KEY, String(!hidden)); } catch { /* 存不了只影响下次打开 */ } };

  const privacy = usePrivacyState();
  const { pathname } = useLocation();
  const current = NAV.find(item => item.path === pathname);
  useEffect(() => { document.title = current ? `${current.label} · 无界推广自动化` : "无界推广自动化"; window.scrollTo(0, 0); }, [current?.label]);

  const test = status?.config.test_mode;
  const connected = !!status?.ok && !!status.shop;
  return (
    <PrivacyContext.Provider value={privacy}>
    <StatusContext.Provider value={{ status, error, reload }}>
      <div className="shell">
        <aside className="sidebar" hidden={hidden}>
          <div className="brand">
            <span className="brand-mark"><Activity size={20} aria-hidden /></span>
            <div><p className="brand-name">无界推广自动化</p><p className="brand-sub">{status?.shop ? <Private>{status.shop.name}</Private> : "未连接店铺"}</p></div>
          </div>
          <nav className="nav" aria-label="主导航">
            {NAV.map(item => (
              <NavLink key={item.path} to={item.path} end={item.path === "/"} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                <item.icon size={16} aria-hidden /><span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
          {/* 常驻的连接状态：不正常时给出去处理的入口。 */}
          <div className="side-status">
            <strong><span className={`dot ${!status ? "" : connected ? "dot-normal" : "dot-warning"}`} />{!status ? "正在连接…" : status.mode === "demo" ? "演示店铺 · 已就绪" : connected ? "店铺 · 已连接" : "店铺 · 需要处理"}</strong>
            {status && <p>{test?.enabled ? `测试模式开 · ${test.plan_ids.length} 条测试计划` : "测试模式关 · 对全店生效"}</p>}
            {(error || (status && !connected)) && <p>{error || status?.message || "连接器没有就绪"}</p>}
            {connected && status?.connector_notice && <p>{status.connector_notice}</p>}
            <Link className="link" to="/settings">{connected ? "查看设置" : "去处理"}</Link>
          </div>
        </aside>
        <main className="main">
          <div className="page">
            <div className="topbar">
              <Button variant="ghost" icon aria-label={hidden ? "展开左侧栏" : "隐藏左侧栏"} title={hidden ? "展开左侧栏" : "隐藏左侧栏"} onClick={toggle} style={{ marginLeft: -8 }}>
                {hidden ? <PanelLeftOpen size={16} aria-hidden /> : <PanelLeftClose size={16} aria-hidden />}
              </Button>
              <p className="crumbs"><span>{status?.shop ? <Private>{status.shop.name}</Private> : "工作台"}</span>{current && <><ChevronRight size={14} aria-hidden /><b>{current.label}</b></>}</p>
              <span className="spacer" />
              {/* 这两个徽标常驻，不要移除：任何页面都要一眼看出是不是真实店铺、动作会不会对全店生效。 */}
              {status && <Badge tone={status.mode === "demo" ? "warning" : "info"} to="/settings">{status.mode === "demo" ? "演示店铺" : "真实店铺"}</Badge>}
              {status && <Badge dot tone={test?.enabled ? "normal" : "urgent"} to="/settings?tab=safety">{test?.enabled ? `测试模式：开（${test.plan_ids.length} 条测试计划）` : "测试模式：关（对全店生效）"}</Badge>}
            </div>
            <div className="page-body" key={pathname}>
              <Routes>{NAV.map(item => <Route key={item.path} path={item.path} element={item.element} />)}</Routes>
            </div>
          </div>
        </main>
      </div>
    </StatusContext.Provider>
    </PrivacyContext.Provider>
  );
}
