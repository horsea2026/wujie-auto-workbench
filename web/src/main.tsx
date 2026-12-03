import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { LayoutCheckBadge } from "./layoutCheck";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><BrowserRouter><App />{/* 排版自查只在开发时出现，见 docs/界面规范.md 第九节 */}{import.meta.env.DEV && <LayoutCheckBadge />}</BrowserRouter></React.StrictMode>,
);
