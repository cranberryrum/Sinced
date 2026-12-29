// Reads files people export: App Store Connect analytics, Instagram, TikTok, or anything with a date column.
import { METRICS, type MetricKey } from "../../shared/schema.ts";

export function table(text: string, by?: string, quotes = true): string[][] {
  // Some exports are UTF-16, which reaches us as text with an empty character between letters
  const clean = text.replace(/^[\uFEFF\uFFFD]+/, "").replace(/\0/g, "").replace(/\r\n?/g, "\n"), head = clean.slice(0, 2000);
  const count = (c: string) => head.split(c).length, sep = by ?? [",", "\t", ";"].sort((a, b) => count(b) - count(a))[0]!;
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    if (quoted) { if (c === '"') { if (clean[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (quotes && c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  // A quote that never closes would swallow the rest of the file, so read it again taking quotes as plain characters
  if (quoted) return table(text, sep, false);
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}
const NAMES: [RegExp, MetricKey][] = [
  [/^impressions/i, "impressions"], [/^product page views/i, "page_views"], [/^(first[- ]time downloads|app units|downloads)/i, "downloads"],
  [/^active devices/i, "active_users"], [/^(video )?views/i, "views"], [/^(accounts )?reach/i, "reach"], [/^likes/i, "likes"], [/^comments/i, "comments"], [/^sav(es|ed)/i, "saves"], [/^(shares|sends)/i, "sends"], [/^(link (clicks|taps)|profile link)/i, "link_taps"], [/^followers/i, "followers"],
];
export const guess = (header: string): MetricKey | null => NAMES.find(([re]) => re.test(header.trim()))?.[1] ?? null;

const TIME = String.raw`(?:,?[T ]\s*\d{1,2}:\d{2}.*)?$`;
const ISO = new RegExp(String.raw`^(\d{4})[-/](\d{1,2})[-/](\d{1,2})` + TIME), SLASH = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{4}|\d{2})` + TIME), DOT = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const WORDS = /^(?:(\d{1,2}) ([a-z]{3,9})|([a-z]{3,9}) (\d{1,2})),? (\d{4})$/i, MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** ISO as is; 12/8/26 is read as month first, Apple's export order, unless told otherwise or the first number can't be a month */
export function toDay(s: string, dayFirst = false): string | null {
  const iso = ISO.exec(s), slash = SLASH.exec(s), dot = DOT.exec(s), words = WORDS.exec(s);
  let y: number, m: number, d: number;
  if (iso) [y, m, d] = [+iso[1]!, +iso[2]!, +iso[3]!];
  else if (slash) { [m, d, y] = [+slash[1]!, +slash[2]!, +slash[3]!]; if (y < 100) y += 2000; if (dayFirst || m > 12) [m, d] = [d, m]; }
  else if (dot) [d, m, y] = [+dot[1]!, +dot[2]!, +dot[3]!];
  else if (words) [d, m, y] = [+(words[1] ?? words[4]!), MONTHS.indexOf((words[2] ?? words[3]!).slice(0, 3).toLowerCase()) + 1, +words[5]!];
  else return null;
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
}
/** 1,234 and 1.234 and 1 234 are all 1234: everything here is a count. 2.3K is 2300. "1,5" is left out, not guessed at */
export function toCount(s: string): number | null {
  const short = /^(\d+)(?:[.,](\d{1,2}))?([KM])$/i.exec(s.replace(/\s/g, ""));
  if (short) return Math.round(Number(`${short[1]}.${short[2] ?? 0}`) * (/k/i.test(short[3]!) ? 1e3 : 1e6));
  const raw = s.replace(/\s/g, ""), n = /^\d{1,3}([,.])\d{2,3}(\1\d{2,3})*$/.test(raw) && /[,.]\d{3}$/.test(raw) ? raw.replace(/[,.]/g, "") : raw;
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : null;
}
type Parsed = { columns: { name: string; key: MetricKey | null }[]; values: { on: string; key: MetricKey; value: number }[]; /** Rows without a date */ skipped: number; /** Values that aren’t a count: -5, n/a, 12% */ unread: number };
/** `keys` says what each column after the date is, for headings that don’t */
export function parseMetrics(text: string, keys?: (MetricKey | null)[]): Parsed {
  // The right separator is the one that finds numbers; counting characters is fooled by 1,234 in a file split by ;
  const all = [undefined, ",", "\t", ";"].map((sep) => read(table(text, sep), keys));
  return all.reduce((a, b) => (b.values.length > a.values.length ? b : a));
}
function read(rows: string[][], keys?: (MetricKey | null)[]): Parsed {
  // One date that can only be day first settles it for the whole file
  const dayFirst = rows.some((r) => { const m = SLASH.exec(r[0]!); return !!m && +m[1]! > 12; }), day = (s: string) => toDay(s, dayFirst);
  // Apple puts a few title lines above the real header, so look for the first row whose next row starts with a date
  const at = rows.findIndex((r, i) => r.length > 1 && !day(r[0]!) && rows[i + 1] && day(rows[i + 1]![0]!));
  if (at < 0) return { columns: [], values: [], skipped: rows.length, unread: 0 };
  const columns = rows[at]!.slice(1).map((n, i) => { const name = n.replace(/\s+/g, " "); return { name, key: keys ? keys[i] ?? null : guess(name) }; });
  // "Impressions" and "Impressions (Unique Devices)" are two numbers; the first one is kept, never the two mixed. First-time downloads win over total
  for (const key of new Set(columns.map((c) => c.key))) {
    const same = columns.filter((c) => c.key === key), keep = same.find((c) => /^(first|app units)/i.test(c.name)) ?? same[0];
    if (key) for (const c of same) if (c !== keep) c.key = null;
  }
  const values = new Map<string, Parsed["values"][number]>(); let skipped = 0, unread = 0;
  for (const r of rows.slice(at + 1)) {
    const on = day(r[0]!);
    if (!on) { skipped++; continue; }
    columns.forEach(({ key }, i) => {
      const s = r[i + 1] ?? "", n = toCount(s);
      if (!key) return;
      // A lone dash is how some exports write an empty cell
      if (n === null) { if (s && !/^[-–—]+$/.test(s)) unread++; return; }
      // The same day twice is a file split by country or device, so the parts add up
      const old = values.get(`${on}|${key}`);
      if (old) old.value = METRICS[key].sum ? old.value + n : n; else values.set(`${on}|${key}`, { on, key, value: n });
    });
  }
  return { columns, values: [...values.values()], skipped, unread };
}
/** First-time downloads of one app in a daily sales report (types 1, 1F and 1T; updates and in-app purchases don't count) */
export function parseSales(tsv: string, appId: string): number {
  const [head, ...rows] = table(tsv, "\t", false), col = (n: string) => head?.indexOf(n) ?? -1, type = col("Product Type Identifier"), units = col("Units"), app = col("Apple Identifier");
  // Not a sales report. Zero would be a number nobody measured
  if (type < 0 || units < 0 || app < 0) throw new Error("Not a sales report");
  const n = rows.filter((r) => r[app] === appId && ["1", "1F", "1T"].includes(r[type]!)).reduce((n, r) => n + Number(r[units]), 0);
  if (!Number.isFinite(n)) throw new Error("Not a sales report");
  return Math.max(0, n);
}
