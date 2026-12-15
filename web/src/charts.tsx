// 图表：不引入图表库，用 SVG 自己画。
import { useEffect, useRef, useState, type ReactNode } from "react";
import "./charts.css";

export interface ChartPoint {
  x: number;
  y: number | null;
  /** 悬停时用它把几条线上“同一个位置”的点对齐显示；不给就用 x。 */
  key?: number;
}
export interface ChartSeries {
  name: string; color: string; points: ChartPoint[];
  /** 用右边那根纵轴。不写就是左轴。 */
  axis?: "right";
  /** 悬停提示里这条线的数值写法；不给就用图的 format。 */
  format?: (value: number | null) => string;
}

export const CHART_TODAY = "#3D5AFE";
export const CHART_PREVIOUS = "#4FB3E8";
export const CHART_SPEND = "#2563EB";
export const CHART_CART_COST = "#E8681F";
export const CHART_ROI = "#0F766E";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const STEPS = [1, 2, 2.5, 4, 5, 8, 10];
/** 从 0 开始、分成 count 格的整齐刻度，最高一格不小于 max。 */
function ticksFromZero(max: number, count: number) {
  const raw = (max > 0 ? max : 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = STEPS.find(step => step * power >= raw - 1e-9)! * power;
  return Array.from({ length: count + 1 }, (_, index) => Number((index * unit).toPrecision(12)));
}

const trim = (value: number, digits: number) => value.toLocaleString("zh-CN", { maximumFractionDigits: digits });
/** 纵轴刻度：金额（分）写成元，只写数字。 */
export const yuanTick = (cents: number) => trim(cents / 100, 2);
export const plainTick = (value: number) => trim(value, 2);

// 估算刻度文字宽度，给纵轴留位置。
const textWidth = (text: string) => [...text].reduce((width, char) => width + (/[一-鿿¥]/.test(char) ? 11 : 6.4), 0);
const GRID = 4;

export function Chart({ label, series, mode = "line", xDomain, xTicks, format, tick, tickRight, tipTitle, height = 220, gap, dots = false }: {
  /** 读屏用的说明：这张图画的是什么。 */
  label: string;
  series: ChartSeries[];
  mode?: "line" | "bar";
  xDomain: [number, number];
  xTicks: { x: number; label: string }[];
  /** 悬停提示里的数值写法。 */
  format: (value: number | null) => string;
  /** 左轴刻度的写法。 */
  tick: (value: number) => string;
  /** 右轴刻度的写法；有用右轴的线时才画右轴。 */
  tickRight?: (value: number) => string;
  tipTitle: (key: number) => string;
  height?: number;
  /** 相邻两个点在横轴上隔得比这个数远，就不连线（中间没采到）。 */
  gap?: number;
  /** 每个点都画一个小圆点。不开时只在每段线的两头画。 */
  dots?: boolean;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const valuesOf = (right: boolean) => series.filter(item => (item.axis === "right") === right)
    .flatMap(item => item.points.map(point => point.y)).filter((value): value is number => value !== null);
  const leftValues = valuesOf(false), rightValues = valuesOf(true);
  const empty = !leftValues.length && !rightValues.length;
  const hasRight = series.some(item => item.axis === "right");
  const leftTicks = ticksFromZero(Math.max(0, ...leftValues), GRID);
  const rightTicks = ticksFromZero(Math.max(0, ...rightValues), GRID);
  const leftLabels = leftTicks.map(tick), rightLabels = rightTicks.map(tickRight ?? tick);
  const left = empty ? 12 : Math.ceil(Math.max(...leftLabels.map(textWidth))) + 10;
  const right = hasRight && !empty ? Math.ceil(Math.max(...rightLabels.map(textWidth))) + 10 : 12;
  const top = 8, bottom = 22;
  const plotWidth = Math.max(0, width - left - right), plotHeight = height - top - bottom;
  const px = (x: number) => left + (x - xDomain[0]) / (xDomain[1] - xDomain[0]) * plotWidth;
  const py = (y: number, item?: ChartSeries) => top + (1 - y / (item?.axis === "right" ? rightTicks[GRID] : leftTicks[GRID])) * plotHeight;
  const gridY = (index: number) => top + (1 - index / GRID) * plotHeight;
  const keyOf = (point: ChartPoint) => point.key ?? point.x;
  // 横轴标签挤不下时隔几个显示一个，保证相邻两个标签至少隔 48px。
  const tickGap = xTicks.length > 1 ? Math.abs(px(xTicks[1].x) - px(xTicks[0].x)) : Infinity;
  const tickStep = tickGap > 0 ? Math.max(1, Math.ceil(48 / tickGap)) : 1;
  const shownTicks = xTicks.filter((_, index) => index % tickStep === 0);

  // 悬停：找离鼠标最近的那个位置，同一个位置上各条线的值一起显示。
  const keys = new Map<number, number>();
  for (const item of series) for (const point of item.points) if (point.y !== null && !keys.has(keyOf(point))) keys.set(keyOf(point), point.x);
  const move = (clientX: number, box: DOMRect) => {
    const x = xDomain[0] + (clientX - box.left - left) / (plotWidth || 1) * (xDomain[1] - xDomain[0]);
    let best: number | null = null, distance = Infinity;
    for (const [key, at] of keys) {
      const away = Math.abs((mode === "bar" ? key + 0.5 : at) - x);
      if (away < distance) { distance = away; best = key; }
    }
    setHover(best);
  };
  const hoverX = hover === null ? null : mode === "bar" ? hover + 0.5 : keys.get(hover) ?? null;
  const hovered = hover === null ? [] : series.map(item => ({ item, point: item.points.find(point => keyOf(point) === hover && point.y !== null) }));

  const band = plotWidth / (xDomain[1] - xDomain[0]);
  const barWidth = Math.max(2, Math.min(14, (band * 0.72 - 2 * (series.length - 1)) / series.length));
  const groupWidth = barWidth * series.length + 2 * (series.length - 1);

  let marks: ReactNode = null;
  if (width > 0 && !empty) {
    marks = mode === "bar" ? series.map((item, index) => item.points.map(point => {
      if (point.y === null) return null;
      const x = px(keyOf(point) + 0.5) - groupWidth / 2 + index * (barWidth + 2);
      const barHeight = Math.max(1, py(0, item) - py(point.y, item));
      return <rect key={`${item.name}-${keyOf(point)}`} x={x} y={py(0, item) - barHeight} width={barWidth} height={barHeight} rx={Math.min(2, barWidth / 2)}
        fill={item.color} opacity={hover === null || hover === keyOf(point) ? 1 : 0.45} />;
    })) : series.map(item => {
      // 缺数的地方、隔得太远的两个点之间断开，不连线。
      const segments: ChartPoint[][] = [];
      let current: ChartPoint[] = [];
      for (const point of item.points) {
        if (point.y === null) { if (current.length) segments.push(current); current = []; continue; }
        if (gap && current.length && point.x - current[current.length - 1].x > gap) { segments.push(current); current = []; }
        current.push(point);
      }
      if (current.length) segments.push(current);
      return <g key={item.name}>
        {segments.map((segment, index) => segment.length > 1 && <path key={index}
          d={segment.map((point, at) => `${at ? "L" : "M"}${px(point.x).toFixed(1)},${py(point.y!, item).toFixed(1)}`).join("")}
          fill="none" stroke={item.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {segments.flatMap((segment, index) => (dots ? segment : segment.length > 1 ? [segment[0], segment[segment.length - 1]] : segment).map((point, at) =>
          <circle key={`${index}-${at}`} cx={px(point.x)} cy={py(point.y!, item)} r={2.5} fill={item.color} />))}
      </g>;
    });
  }

  const tipLeft = hoverX === null ? 0 : px(hoverX);
  return <div className="chart" ref={ref} style={{ height }}
    onMouseMove={event => !empty && move(event.clientX, event.currentTarget.getBoundingClientRect())} onMouseLeave={() => setHover(null)}>
    {width > 0 && <svg width={width} height={height} role="img" aria-label={label}>
      {!empty && leftTicks.map((value, index) => <g key={index}>
        <line className={index === 0 ? "chart-axis" : "chart-gridline"} x1={left} x2={left + plotWidth} y1={gridY(index)} y2={gridY(index)} />
        {leftValues.length > 0 && <text x={left - 6} y={gridY(index)} textAnchor="end" dominantBaseline="middle">{leftLabels[index]}</text>}
        {hasRight && rightValues.length > 0 && <text x={left + plotWidth + 6} y={gridY(index)} textAnchor="start" dominantBaseline="middle">{rightLabels[index]}</text>}
      </g>)}
      {empty && <line className="chart-axis" x1={left} x2={left + plotWidth} y1={top + plotHeight} y2={top + plotHeight} />}
      {shownTicks.map(({ x, label }) => <text key={x} x={px(x)} y={height - 6} textAnchor="middle">{label}</text>)}
      {hoverX !== null && mode === "line" && <line className="chart-cross" x1={px(hoverX)} x2={px(hoverX)} y1={top} y2={top + plotHeight} />}
      {marks}
      {mode === "line" && hovered.map(({ item, point }) => point && <circle key={item.name} cx={px(point.x)} cy={py(point.y!, item)} r={4}
        fill={item.color} stroke="var(--surface)" strokeWidth={2} />)}
      {empty && <text className="chart-empty" x={left + plotWidth / 2} y={top + plotHeight / 2} textAnchor="middle">暂无数据</text>}
    </svg>}
    {hover !== null && hoverX !== null && <div className="chart-tip" style={tipLeft > width / 2 ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}>
      <div className="chart-tip-title">{tipTitle(hover)}</div>
      {hovered.map(({ item, point }) => <div className="chart-tip-row" key={item.name}>
        <span><i style={{ background: item.color }} />{item.name}</span>
        <b>{(item.format ?? format)(point?.y ?? null)}</b>
      </div>)}
    </div>}
  </div>;
}

/** 图例。shape 是圆点还是短线；给了 value 就在名称后面显示数值；side 靠右放一句说明。 */
export function ChartLegend({ items, shape = "dot", side }: { items: { name: string; color: string; value?: ReactNode }[]; shape?: "dot" | "line"; side?: ReactNode }) {
  return <div className="chart-legend">
    {items.map(item => <span key={item.name}>
      <i className={shape} style={shape === "dot" ? { background: item.color } : { borderColor: item.color }} />{item.name}{item.value != null && <b>{item.value}</b>}
    </span>)}
    {side && <span className="chart-legend-side">{side}</span>}
  </div>;
}
