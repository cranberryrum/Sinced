// Sums and scores. The one rule: estimates and examples never reach a total.
import { covers, METRICS, type MetricKey, type MetricRow, type Rec, type Source } from "../shared/schema.ts";
import { list, metrics } from "./db.ts";

export const today = () => new Date().toLocaleDateString("en-CA"); // the machine's own day, as 2026-12-29
export const addDays = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** The Monday of the week a day is in */
export const monday = (d: string) => addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const REAL: Source[] = ["connected", "import", "manual"];

/** When two sources cover the same day, the more direct one wins; they're never added together */
export function daily(rows: MetricRow[]): MetricRow[] {
  const best = new Map<string, MetricRow>();
  for (const r of rows) {
    if (!REAL.includes(r.source)) continue;
    const k = `${r.on}|${r.key}|${r.content_id ?? ""}`, old = best.get(k);
    if (!old || REAL.indexOf(r.source) < REAL.indexOf(old.source)) best.set(k, r);
  }
  return [...best.values()].sort((a, b) => a.on.localeCompare(b.on));
}
/** A post's numbers are running totals, so what counts in a window is how far each one moved, not every reading added up */
function gained(key: MetricKey, readings: MetricRow[], from: string): MetricRow[] {
  const at = new Map<string, number>(), before = metrics({ key, to: addDays(from, -1) }).filter((r) => r.content_id);
  for (const r of daily(before)) at.set(r.content_id!, r.value);
  return readings.map((r) => { const was = at.get(r.content_id!) ?? 0; at.set(r.content_id!, Math.max(was, r.value)); return { ...r, value: Math.max(0, r.value - was) }; });
}
export function totals(key: MetricKey, from: string, to: string) {
  const all = daily(metrics({ key, from, to })), app = all.filter((r) => !r.content_id), byDay = app.filter((r) => covers(r) === 1);
  // A figure for a whole month is never added to the days inside it: use the days, or failing that the newest such figure
  const whole = byDay.length ? byDay : app.slice(-1), rows = whole.length ? whole : METRICS[key].sum ? gained(key, all, from) : all;
  if (!rows.length) return null;
  const last = rows.at(-1)!;
  if (METRICS[key].sum) {
    const sources = [...new Set(rows.map((r) => r.source))];
    return { value: rows.reduce((n, r) => n + r.value, 0), latest: last.on, days: new Set(rows.map((r) => r.on)).size, source: REAL.filter((s) => sources.includes(s)).at(-1)!, note: rows.length === 1 ? last.note : "", covers: rows.length === 1 ? covers(last) : 1 };
  }
  return { value: last.value, latest: last.on, days: rows.length, source: last.source, note: last.note, covers: 1 };
}
export const iceScore = (e: Pick<Rec<"experiment">, "impact" | "confidence" | "ease">) => e.impact * e.confidence * e.ease;

/** Content numbers are running totals, so the latest reading per number is the one that counts */
export function performance() {
  const rows = daily(metrics()).filter((r) => r.content_id);
  return list("content").filter((c) => c.status === "published").map((c) => {
    const numbers: Partial<Record<MetricKey, number>> = {}; let read = "";
    for (const r of rows) if (r.content_id === c.id) { numbers[r.key] = r.value; if (r.on > read) read = r.on; }
    const base = numbers.reach || numbers.views || 0;
    // Sends and saves are what platforms reward and what brings strangers in; likes are cheap
    const spread = base ? ((numbers.sends ?? 0) + (numbers.saves ?? 0)) / base : null;
    return { id: c.id, title: c.title, platform: c.platform, territory: c.territory, campaign_id: c.campaign_id, published_on: c.published_on, numbers, spread, has_data: Object.keys(numbers).length > 0, /** The day its newest number was read */ read };
  });
}
/** Averages by format and territory. Under three posts is an anecdote, and says so */
export function patterns() {
  const p = performance().filter((x) => x.has_data);
  const by = (key: "platform" | "territory") => Object.entries(Object.groupBy(p, (x) => x[key])).map(([name, xs]) => {
    const mean = (f: (x: (typeof p)[number]) => number | null) => { const v = xs!.map(f).filter((n): n is number => n !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    return { name, posts: xs!.length, views: mean((x) => x.numbers.views ?? x.numbers.reach ?? null), spread: mean((x) => x.spread), enough: xs!.length >= 3 };
  }).sort((a, b) => (b.spread ?? 0) - (a.spread ?? 0));
  return { platform: by("platform"), territory: by("territory") };
}
