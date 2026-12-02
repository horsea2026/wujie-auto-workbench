// 导航注册表。新增一个页面：在 pages 下建组件，然后在这里加一行（顺序就是左侧导航的顺序）。
// icon 从 lucide-react 里选一个贴近含义的图标。
import type { ReactElement } from "react";
import { LayoutDashboard, Settings as SettingsIcon, type LucideIcon } from "lucide-react";
import { Overview } from "./pages/Overview";
import { Settings } from "./pages/Settings";

export interface NavItem { path: string; label: string; icon: LucideIcon; element: ReactElement }

export const NAV: NavItem[] = [
  { path: "/", label: "总览", icon: LayoutDashboard, element: <Overview /> },
  { path: "/settings", label: "设置", icon: SettingsIcon, element: <Settings /> },
];
