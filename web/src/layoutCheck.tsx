// 排版自查：把 docs/界面规范.md 第九节里能量出来的几条变成自动检查。
// 只在 npm run dev 时出现在页面右下角；有问题时显示“排版自查：N 处”，点开能看到是哪里、为什么。
// Codex 自测页面时也可以直接调用 window.layoutCheck()，返回问题清单（空数组表示通过）。
import { useEffect, useState } from "react";

export interface LayoutIssue { kind: "对齐" | "太挤" | "横向滚动"; message: string; el: Element }

const BOX = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), select, .btn";
const SKIP = ".segmented, .choice, .layout-check, .sidebar, .topbar, .menu-pop, .colset";
const label = (el: Element) => (el.getAttribute("aria-label") || el.getAttribute("placeholder") || (el as HTMLElement).innerText || (el as HTMLInputElement).value || el.tagName.toLowerCase()).trim().slice(0, 14);
const visible = (r: DOMRect) => r.width > 4 && r.height > 4;
// 在滚动容器里的元素，只算屏幕上真正露出来的那一部分：被滚到看不见的部分量出来会和容器外面的内容重叠，其实并没有挨在一起。
// 整个都看不见时返回 null。
function shown(el: Element, rect: DOMRect): DOMRect | null {
  let { top, bottom, left, right } = rect;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p); if (!/(auto|scroll|hidden)/.test(o.overflowX + o.overflowY)) continue;
    const c = p.getBoundingClientRect();
    top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); left = Math.max(left, c.left); right = Math.min(right, c.right);
    if (bottom - top <= 4 || right - left <= 4) return null;
  }
  return new DOMRect(left, top, right - left, bottom - top);
}
const area = (el: Element) => el.closest(".modal, .panel, .page-header, .date-bar") ?? el.closest(".page");

export function layoutCheck(): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const root = document.querySelector(".modal") ?? document.querySelector(".page");
  if (!root) return issues;

  // 一、同一行里的输入框和按钮要上下对齐；控件之间上下、左右至少留 8px（这里量到小于 6px 才报）。
  const boxes = [...root.querySelectorAll(BOX)].filter(el => !el.closest(SKIP)).map(el => ({ el, r: shown(el, el.getBoundingClientRect())!, a: area(el) })).filter(b => b.r && visible(b.r));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.a !== b.a || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const overlapY = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    const overlapX = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const gapX = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right);
    const gapY = Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom);
    const sameRow = overlapY > Math.min(a.r.height, b.r.height) * 0.4;
    const sameCol = overlapX > Math.min(a.r.width, b.r.width) * 0.5;
    if (sameRow && gapX < 48) {
      const diff = Math.abs((a.r.top + a.r.bottom) / 2 - (b.r.top + b.r.bottom) / 2);
      if (diff > 3) issues.push({ kind: "对齐", el: b.el, message: `“${label(a.el)}”和“${label(b.el)}”在同一行，但上下差了 ${Math.round(diff)}px。几个输入框加按钮用 FormRow。` });
      else if (gapX < 6) issues.push({ kind: "太挤", el: b.el, message: `“${label(a.el)}”和“${label(b.el)}”左右只隔 ${Math.round(gapX)}px，至少 8px。` });
    } else if (sameCol && gapY >= -2 && gapY < 6) {
      issues.push({ kind: "太挤", el: b.el, message: `“${label(a.el)}”和“${label(b.el)}”上下只隔 ${Math.round(Math.max(gapY, 0))}px，至少 8px。多行同类记录用表格，多块内容用 stack。` });
    }
  }

  // 二、文字不能贴着或压着旁边的按钮、开关、输入框。
  const controls = [...root.querySelectorAll(BOX + ", input.switch")].filter(el => !el.closest(SKIP)).map(el => ({ el, r: shown(el, el.getBoundingClientRect())! })).filter(c => c.r && visible(c.r));
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const host = node.parentElement;
    if (!host || !node.textContent?.trim() || host.closest(SKIP) || host.closest("button, a, select, option, label.field")) continue;
    range.selectNodeContents(node);
    for (const full of range.getClientRects()) {
      const r = shown(host, full);
      if (!r || !visible(r)) continue;
      for (const c of controls) {
        if (c.el.contains(host) || host.contains(c.el) || area(c.el) !== area(host)) continue;
        // 开关和它自己的文字说明在同一个 label 里，间距由组件保证
        if (c.el.closest("label") && c.el.closest("label") === host.closest("label")) continue;
        const overlapY = Math.min(r.bottom, c.r.bottom) - Math.max(r.top, c.r.top);
        const gapX = Math.max(r.left, c.r.left) - Math.min(r.right, c.r.right);
        if (overlapY > Math.min(r.height, c.r.height) * 0.5 && gapX < 4) {
          issues.push({ kind: "太挤", el: c.el, message: `文字“${node.textContent.trim().slice(0, 14)}”${gapX < 0 ? "压住了" : "贴着"}“${label(c.el)}”。长文字放到说明里（SettingRow 的 note），或给它换行的空间。` });
        }
      }
    }
  }

  // 三、弹窗里不能有横向滚动条；页面上只有指标很多的数据表格允许横向滚动。
  for (const el of root.querySelectorAll<HTMLElement>("*")) {
    if (el.scrollWidth <= el.clientWidth + 2 || el.closest(SKIP)) continue;
    const overflow = getComputedStyle(el).overflowX;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    if (el.closest(".modal")) issues.push({ kind: "横向滚动", el, message: `弹窗里的内容比弹窗宽 ${el.scrollWidth - el.clientWidth}px，出现了横向滚动条。给 Modal 传 size="lg" 或 "xl"。` });
    else if (!el.querySelector("table")) issues.push({ kind: "横向滚动", el, message: `这一块内容比容器宽 ${el.scrollWidth - el.clientWidth}px，出现了横向滚动条。` });
  }

  // 四、表格里，表头和它下面的数字要朝同一边对齐，数字不能被格子截掉。
  const side = (el: Element) => { const a = getComputedStyle(el).textAlign; return a === "right" || a === "end" ? "右" : a === "center" ? "中" : "左"; };
  // 一格里文字最靠右的位置（不算图标）。
  const textRight = (el: Element) => {
    let right = -Infinity;
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      if (!node.textContent?.trim()) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) right = Math.max(right, r.right);
    }
    return right;
  };
  for (const table of root.querySelectorAll("table")) {
    if (table.closest(SKIP)) continue;
    const heads = [...table.querySelectorAll("thead th")].filter(th => (th as HTMLTableCellElement).colSpan === 1 && th.textContent?.trim());
    const row = table.querySelector("tbody tr");
    if (!row || !heads.length) continue;
    for (const cell of row.children) {
      if (!cell.textContent?.trim() || cell.querySelector("input, select, button.btn")) continue;
      const c = cell.getBoundingClientRect();
      if (!visible(c)) continue;
      // 多层表头时，取和这一格左右边都对得上的那个表头格。
      const head = heads.filter(th => { const h = th.getBoundingClientRect(); return Math.abs(h.left - c.left) < 2 && Math.abs(h.right - c.right) < 2; }).pop();
      if (!head) continue;
      if (side(head) !== side(cell) && (side(head) === "右" || side(cell) === "右")) {
        issues.push({ kind: "对齐", el: head, message: `表头“${head.textContent!.trim().slice(0, 10)}”靠${side(head)}，下面的内容靠${side(cell)}，没有对在一条线上。数字列的表头和数字都靠右。` });
      } else if (side(cell) === "右") {
        // 都靠右时，再量文字本身：表头文字的右边要和数字的右边对齐（排序图标不算）。
        const diff = Math.abs(textRight(head) - textRight(cell));
        if (diff > 2) issues.push({ kind: "对齐", el: head, message: `表头“${head.textContent!.trim().slice(0, 10)}”的文字右边和下面数字的右边差了 ${Math.round(diff)}px。数字的右边要对齐表头文字的右边。` });
      }
    }
    for (const cell of table.querySelectorAll<HTMLElement>("tbody td")) {
      if (cell.scrollWidth > cell.clientWidth + 2 && getComputedStyle(cell).overflowX !== "visible" && !cell.querySelector(".name-clip")) {
        issues.push({ kind: "对齐", el: cell, message: `表格里“${cell.innerText.trim().slice(0, 10)}”比格子宽，被截掉了一部分。` });
      }
    }
  }

  // 同一个元素同一类问题只报一次
  const seen = new Set<string>();
  return issues.filter(i => { const k = i.kind + "|" + i.message; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** 右下角的自查角标。没有问题时显示“排版自查：通过”，3 秒后淡出。 */
export function LayoutCheckBadge() {
  const [issues, setIssues] = useState<LayoutIssue[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let timer = 0;
    const run = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setIssues(layoutCheck()), 700); };
    const observer = new MutationObserver(records => { if (records.some(r => !(r.target as Element).closest?.(".layout-check") && !(r.target.parentElement?.closest(".layout-check")))) run(); });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
    window.addEventListener("resize", run); run();
    (window as any).layoutCheck = () => layoutCheck().map(i => `${i.kind}：${i.message}`);
    return () => { observer.disconnect(); window.removeEventListener("resize", run); window.clearTimeout(timer); };
  }, []);
  useEffect(() => {
    document.querySelectorAll(".layout-issue").forEach(el => el.classList.remove("layout-issue"));
    if (open) issues.forEach(i => i.el.classList.add("layout-issue"));
  }, [issues, open]);
  if (!issues.length) return null;
  return (
    <div className="layout-check">
      {open && <ol>{issues.map((i, n) => <li key={n} onMouseEnter={() => i.el.scrollIntoView({ block: "center", behavior: "smooth" })}><b>{i.kind}</b>{i.message}</li>)}</ol>}
      {open && <button type="button" onClick={() => navigator.clipboard?.writeText(`当前页面 ${location.pathname}${location.search} 的排版自查没有通过，请按 docs/界面规范.md 第九节改：\n` + issues.map((i, n) => `${n + 1}. ${i.kind}：${i.message}`).join("\n"))}>复制给 Codex</button>}
      <button type="button" onClick={() => setOpen(!open)}>排版自查：{issues.length} 处{open ? "（点击收起）" : "（点击查看）"}</button>
    </div>
  );
}
