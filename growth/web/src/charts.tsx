// Charts. One series each, one hue, because the title already says what it is.
// Orange passes the palette check on white; teal is too grey to be a data colour.
// Everything a tooltip shows is also in a table on the page.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Source } from "../../shared/schema.ts";
import { SOURCES } from "../../shared/schema.ts";
import { addDays, daysBetween, number, short, withDay } from "./dates.ts";
import "./modules/numbers.css";

export const MARK = "#f1622a";
export type Point = { on: string; value: number; source?: Source; note?: string };

/** Round axis steps: 1, 2 or 5 times a power of ten, whole numbers only */
export function ticks(max: number, want = 3): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / want, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, set] = useState(0);
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.floor(e!.contentRect.width))); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}
type SeriesProps = {
  points: Point[]; from: string; to: string; label: string; kind: "bars" | "line"; h?: number;
  /** Position in a list: 1 is best, so it's drawn at the top */ rank?: boolean; suffix?: string; tip?: (p: Point) => ReactNode;
};
/** Columns for counts, a line for levels. Never a line from one point, and gaps stay gaps */
export function Series({ points, from, to, label, kind, h = 132, rank, suffix = "", tip }: SeriesProps) {
  const [ref, w] = useWidth(), [at, setAt] = useState<number | null>(null), id = useId();
  const span = Math.max(1, daysBetween(from, to)), size = kind === "bars" ? (span > 730 ? 30 : span > 120 ? 7 : 1) : 1;
  const xs = size === 1 ? points : [...Map.groupBy(points, (p) => Math.floor(daysBetween(from, p.on) / size))].sort((a, b) => a[0] - b[0]).map(([i, ps]) => ({ on: addDays(from, i * size), value: ps.reduce((n, p) => n + p.value, 0), source: ps[0]!.source, note: `${Math.min(size, daysBetween(from, to) + 1 - i * size)} days from this day` }));
  const top = Math.max(1, ...xs.map((p) => p.value)), marks = rank ? [...new Set([1, ...ticks(top).slice(1)])] : ticks(top), max = marks.at(-1)!;
  const left = Math.max(...marks.map((t) => (number(t) + (rank ? "" : suffix)).length)) * 7 + 10, right = 8, up = 10, down = 22, pw = Math.max(1, w - left - right), ph = h - up - down;
  const slots = Math.floor(span / size) + 1, slot = pw / slots;
  const x = (on: string) => (kind === "bars" ? left + (Math.floor(daysBetween(from, on) / size) + 0.5) * slot : left + 6 + (daysBetween(from, on) / span) * (pw - 12));
  const y = (v: number) => (rank ? up + ((v - 1) / Math.max(1, max - 1)) * ph : up + ph - (v / max) * ph);
  const bw = Math.min(24, Math.max(1.5, slot - 2)), active = at !== null ? xs[at] : undefined;
  const near = (e: PointerEvent<HTMLDivElement>) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; let best = 0; xs.forEach((p, i) => { if (Math.abs(x(p.on) - px) < Math.abs(x(xs[best]!.on) - px)) best = i; }); setAt(xs.length ? best : null); };
  const key = (e: KeyboardEvent) => { const go = { ArrowRight: (at ?? -1) + 1, ArrowLeft: (at ?? xs.length) - 1, Home: 0, End: xs.length - 1 }[e.key]; if (go !== undefined) { e.preventDefault(); setAt(Math.min(xs.length - 1, Math.max(0, go))); } };
  const bar = (p: Point) => { const X = x(p.on) - bw / 2, t = y(p.value), b = up + ph, r = Math.min(4, bw / 2, Math.max(0, b - t)); return `M${X},${b}V${t + r}Q${X},${t} ${X + r},${t}H${X + bw - r}Q${X + bw},${t} ${X + bw},${t + r}V${b}Z`; };
  // A level nobody read for over two weeks isn't known, so the line stops there
  const runs = xs.reduce<Point[][]>((g, p) => { const last = g.at(-1)?.at(-1); if (last && daysBetween(last.on, p.on) <= Math.max(rank ? 45 : 14, span / 8)) g.at(-1)!.push(p); else g.push([p]); return g; }, []);
  const ends = span < 1 ? [from] : [from, ...(w > 420 ? [addDays(from, Math.round(span / 2))] : []), to];
  const say = (p: Point) => `${rank ? "Number " : ""}${number(p.value)}${suffix}, ${withDay(p.on)}`;
  return <div ref={ref} className="ch" style={{ height: h }} tabIndex={0} role="group" aria-label={`${label}, ${xs.length} points from ${short(from)} to ${short(to)}. Use the arrow keys to read them.`} aria-describedby={id}
    onPointerMove={near} onPointerDown={near} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
    {w > 0 && <svg width={w} height={h} aria-hidden>
      {marks.map((t) => <g key={t}><line x1={left} x2={w - right} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={left - 8} y={y(t) + 4} textAnchor="end">{number(t)}{rank ? "" : suffix}</text></g>)}
      {ends.map((d, i) => <text key={d + i} x={i === 0 ? left : i === ends.length - 1 ? w - right : (left + w - right) / 2} y={h - 4} textAnchor={i === 0 ? "start" : i === ends.length - 1 ? "end" : "middle"}>{short(d)}</text>)}
      {kind === "bars" ? xs.map((p, i) => <path key={p.on} d={bar(p)} fill={MARK} opacity={at === null || at === i ? 1 : 0.45} />) : <>
        {active && <line x1={x(active.on)} x2={x(active.on)} y1={up} y2={up + ph} stroke="var(--outline)" />}
        {runs.filter((r) => r.length > 1).map((r) => <path key={r[0]!.on} d={r.map((p, i) => `${i ? "L" : "M"}${x(p.on)},${y(p.value)}`).join("")} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {xs.map((p, i) => (i === at || i === xs.length - 1 || xs.length <= 16 || runs.some((r) => r.length === 1 && r[0] === p)) && <circle key={p.on} cx={x(p.on)} cy={y(p.value)} r={i === at ? 6 : 4} fill={MARK} stroke="var(--card)" strokeWidth={2} />)}</>}
    </svg>}
    {active && <div className="ch-tip" style={{ left: Math.min(Math.max(x(active.on), 84), Math.max(84, w - 84)) }}><b className="num">{rank && "Number "}{number(active.value)}{suffix}</b><span>{withDay(active.on)}</span>{active.note && size > 1 && <span>{active.note}</span>}{tip?.(active) ?? (active.source && size === 1 && <span>{SOURCES[active.source].label}</span>)}</div>}
    <span id={id} className="vh" aria-live="polite">{active && say(active)}</span>
  </div>;
}
/** How big each thing is, side by side. The number sits at the end of its bar */
export function Rows({ rows, format = number }: { rows: { name: ReactNode; key: string; value: number | null; note?: ReactNode; faded?: boolean }[]; format?: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value ?? 0), 0);
  return <div className="ch-rows">{rows.map((r) => <div key={r.key}><div className="row between"><b>{r.name}</b>{r.note && <span className="soft small">{r.note}</span>}</div>
    <div className="ch-row"><i style={{ width: `${max && r.value ? Math.max(1, (r.value / max) * 82) : 0}%`, background: r.faded ? "var(--outline)" : MARK }} /><span className="num">{r.value === null ? "No numbers" : format(r.value)}</span></div></div>)}</div>;
}
/** Part of a whole, where the whole is known */
export const Share = ({ part, label }: { part: number; label: string }) => <div className="ch-share" role="img" aria-label={label}><i style={{ width: `${Math.min(100, part * 100)}%` }} /></div>;
