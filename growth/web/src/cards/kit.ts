// What every card is drawn with: themes, sizes, text that always fits, and a few
// shapes. Everything is SVG text in a 360-wide space, saved at 1080 or 2160.
// No framework and no network, so the public page can use it too.

export const W = 360;
export const FORMATS = {
  "1:1": { h: 360, name: "Square", use: "Posts and messages" },
  "4:5": { h: 450, name: "Portrait", use: "Feed posts and carousels" },
  "9:16": { h: 640, name: "Story", use: "Stories, Reels and TikTok" },
} as const;
export type Format = keyof typeof FORMATS;

/** bg and on: the theme and text on it. pop and onPop: its second colour. onPaper: readable on white */
export type Theme = { name: string; pattern: string; bg: string; on: string; pop: string; onPop: string; deep: string; pale: string; pupil: string; glow: string; glowText: string; onPaper: string };
const theme = (name: string, bg: string, pop: string, deep: string, pale: string, o: Partial<Theme> = {}): Theme => ({ name, pattern: name, bg, on: "#fff", pop, onPop: deep, deep, pale, pupil: deep, glow: bg, glowText: pop, onPaper: bg, ...o });
/** The app's own share colours (SharePalette in ShareCardArt.swift) */
export const THEMES = {
  waves: theme("Waves", "#0E7C7B", "#8FE3CF", "#063B3C", "#E8F8F3"),
  mosaic: theme("Mosaic", "#F1622A", "#FFC66B", "#243721", "#FFF0E6", { glowText: "#FFE3CF" }),
  clouds: theme("Clouds", "#4B800E", "#BDD47E", "#1E3606", "#F3F8E4"),
  eyes: theme("Eyes", "#FA96A1", "#F03234", "#4A0C12", "#FFF1F2", { on: "#4A0C12", onPop: "#fff", glowText: "#FFDDE1", onPaper: "#F03234" }),
  puffs: theme("Puffs", "#C09CF9", "#6E45D8", "#2A1C57", "#F5EFFF", { on: "#2A1C57", onPop: "#fff", glowText: "#E6D8FF", onPaper: "#6E45D8" }),
  circles: theme("Circles", "#4D4AFD", "#A9B8FF", "#1B1A3A", "#EEEEFF"),
  blooms: theme("Blooms", "#D23C77", "#FFD45E", "#5E0F31", "#FFF0F5"),
  steps: theme("Steps", "#1F1F24", "#FF7A2F", "#43434E", "#FFF1E4", { onPop: "#1F1F24", pupil: "#1F1F24", glow: "#FF7A2F", glowText: "#FFC29E", onPaper: "#E4601A" }),
} as const satisfies Record<string, Theme>;
export type ThemeName = keyof typeof THEMES;
export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];
export const INK = "#1D1C1E", GREY = "#6D6C70";

/** Where fonts, patterns and the icon are served from. The public page sets its own */
export const files = { base: "/" };

// ── Text ──
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FAMILY = "Allo, system-ui, sans-serif";
type Weight = 500 | 600 | 700 | 900;
let pen: CanvasRenderingContext2D | null = null;
export function width(s: string, size: number, w: Weight = 600, ls = 0) {
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.font = `${w} 100px ${FAMILY}`;
  return ((pen.measureText(s).width / 100) + ls * [...s].length) * size;
}
type Ink = { s: number; f: string; w?: Weight; a?: "start" | "middle" | "end"; ls?: number; x?: string };
export const T = (x: number, y: number, s: string, o: Ink) => `<text x="${n(x)}" y="${n(y)}" font-family="${FAMILY}" font-size="${n(o.s)}" font-weight="${o.w ?? 600}" fill="${o.f}" text-anchor="${o.a ?? "start"}" letter-spacing="${n((o.ls ?? 0) * o.s)}" ${o.x ?? ""}>${esc(s)}</text>`;
/** The largest size, up to `size`, at which one line fits */
export const fit = (s: string, max: number, size: number, w: Weight = 600, ls = 0) => Math.min(size, max / Math.max(width(s, 1, w, ls), 1e-6));
const wrap = (s: string, size: number, max: number, w: Weight, ls: number) => {
  const out: string[] = [];
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const last = out.at(-1);
    if (last !== undefined && width(`${last} ${word}`, size, w, ls) <= max) out[out.length - 1] = `${last} ${word}`; else out.push(word);
  }
  return out;
};
export type Block = { h: number; w: number; size: number; n: number; rows: string[]; at: (top: number) => string };
/** Words in a box: as big as they can be, evenly broken, never cut off. at(top) draws them */
export function block(s: string, x: number, max: number, o: Ink & { lines?: number; maxH?: number; lh?: number }): Block {
  const w = o.w ?? 600, ls = o.ls ?? -0.01, lh = o.lh ?? 1.1, most = o.lines ?? 2, tall = (count: number, size: number) => size * (0.92 + (count - 1) * lh);
  s = s.trim();
  if (!s) return { h: 0, w: 0, size: 0, n: 0, rows: [], at: () => "" };
  let size = o.s, used = s, lines: string[] = [];
  for (; ; size *= 0.96) {
    // A word far too long to fit is broken rather than shrunk to nothing
    const cut = size < o.s * 0.6 ? s.split(/\s+/).flatMap((word) => { const out = [""]; for (const ch of word) { if (width(out.at(-1) + ch, size, w, ls) > max) out.push(""); out[out.length - 1] += ch; } return out; }).join(" ") : s;
    lines = wrap(cut, size, max, w, ls); used = cut;
    if (size < 4 || (lines.length <= most && lines.every((l) => width(l, size, w, ls) <= max) && tall(lines.length, size) <= (o.maxH ?? 1e9))) break;
  }
  // Same number of lines, but as even as possible
  let lo = 0, hi = max;
  if (lines.length > 1) for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2, t = wrap(used, size, mid, w, ls); if (t.length <= lines.length && t.every((l) => width(l, size, w, ls) <= mid)) { hi = mid; lines = t; } else lo = mid; }
  return { h: tall(lines.length, size), w: Math.max(...lines.map((l) => width(l, size, w, ls))), size, n: lines.length, rows: lines, at: (top) => lines.map((l, i) => T(x, top + size * (0.74 + i * lh), l, { ...o, s: size, w, ls })).join("") };
}

// ── Shapes ──
export const n = (x: number) => Math.round(x * 100) / 100;
export const R = (x: number, y: number, w: number, h: number, r: number, f: string, m = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${f}" ${m}/>`;
export const C = (x: number, y: number, r: number, f: string, m = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" ${m}/>`;
/** An upright oval, centred on x, y */
export const oval = (x: number, y: number, w: number, h: number, f: string) => R(x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2, f);
/** The pair of oval eyes, centred on x, y. h is their height */
export const eyes = (x: number, y: number, h: number, f: string) => oval(x - h * 0.4, y, h * 0.66, h, f) + oval(x + h * 0.4, y, h * 0.66, h, f);
/** Heads along the foot of the card, all looking up at the words */
/** A row of them along the foot, leaving the left corner clear for the mark */
export function crowd(t: Theme, H: number, h: number) {
  const set = [[162, 0.72, t.pop, 0.6], [242, 1, t.pale, -0.1], [322, 0.8, t.deep, -0.8]] as const;
  return set.map(([x, k, f, dx]) => { const w = 84, top = H - h * k; return R(x - w / 2, top, w, h + 60, w / 2, f) + lookers(x, top + 36, 32, t.pupil, dx, -1); }).join("");
}
/** Eyes with pupils that look somewhere: dx and dy from -1 to 1 */
export const lookers = (x: number, y: number, h: number, pupil: string, dx: number, dy: number, gap = 0.08) => [-1, 1].map((k) => { const w = h * 0.68, cx = x + k * (w / 2 + h * gap); return oval(cx, y, w, h, "#fff") + oval(cx + dx * w * 0.17, y + dy * h * 0.17, w * 0.62, h * 0.62, pupil); }).join("");
let ids = 0;
export const id = () => `c${++ids}`;
export const rng = (s: number) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** The app icon and name, small. y is the baseline */
export function mark(x: number, y: number, f: string, a: "start" | "middle" | "end" = "start") {
  const w = 26 + width("Sinced", 12.5), l = a === "middle" ? x - w / 2 : a === "end" ? x - w : x, i = id();
  return `<clipPath id="${i}">${R(l, y - 14.5, 20, 20, 5, "#000")}</clipPath><image href="${files.base}icon.jpg" x="${n(l)}" y="${n(y - 14.5)}" width="20" height="20" clip-path="url(#${i})"/>` + T(l + 26, y, "Sinced", { s: 12.5, f });
}
/** A theme's pattern filling a box. In a tall one the top and bottom halves part, leaving its plain middle longer */
export function pattern(t: Theme, x: number, y: number, w: number, h: number) {
  const mid = Math.min(w, h) / 2, half = (top: number, from: number) => { const i = id(); return `<clipPath id="${i}">${R(x, from, w, mid, 0, "#000")}</clipPath><image href="${files.base}patterns/${t.pattern}.svg" x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(w)}" clip-path="url(#${i})"/>`; };
  return R(x, y, w, h, 0, t.bg) + half(y, y) + half(y + h - w, y + h - mid);
}

// ── Dates ──
const noon = (d: string) => new Date(d + "T12:00:00Z");
export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(+noon(d)) && noon(d).toISOString().startsWith(d);
export const todayIs = () => new Date().toLocaleDateString("en-CA");
export const UNITS = ["day", "week", "month", "year"] as const;
export type Unit = (typeof UNITS)[number];
/** Whole units from one date to another, the way people count anniversaries */
export function count(from: string, to: string, unit: Unit): number {
  const a = noon(from), b = noon(to), days = Math.round((+b - +a) / 864e5);
  if (days <= 0) return 0;
  if (unit === "day") return days;
  if (unit === "week") return Math.floor(days / 7);
  // The 31st counts as reached on the last day of a shorter month
  const end = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
  const m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < Math.min(a.getUTCDate(), end) ? 1 : 0);
  return unit === "month" ? m : Math.floor(m / 12);
}
export const say = (d: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(noon(d));
export const shift = (d: string, days: number) => { const x = noon(d); x.setUTCDate(x.getUTCDate() + days); return x.toISOString().slice(0, 10); };
export const commas = (x: number) => x.toLocaleString("en-US");
const SMALL = new Set("my our the a an no last first quit quitting stopped started starting began moved got went left met had did changed cleaned watered called saw bought sold lost joined finished broke took gave drank ate visited washed replaced cut since day being going not something we you they he she it".split(" "));
const NAMED_ED = /^(jared|ahmed|moham+ed|muham+ed|khaled|waleed|saeed|alfred|wilfred|winifred|mildred)$/i;
/** "Moved to Berlin" reads as "moved to Berlin" after "days since". Names keep their capitals */
export const after = (s: string) => { const first = s.trim().split(/\s/)[0] ?? ""; return (SMALL.has(first.toLowerCase()) || /^[a-z]{3,}ed$/i.test(first) && !NAMED_ED.test(first)) && !/^.\p{Lu}/u.test(first) ? s.trim().replace(/^./u, (c) => c.toLowerCase()) : s.trim(); };

// ── What a drawing is handed ──
export type Photo = { href: string; w: number; h: number };
export type Entry = { n: number; v: string; unit: Unit; word: string; lead: string; t: string; title: string; start: string; today: string };
export type Ctx = {
  H: number; t: Theme; themeName: ThemeName;
  /** Top and bottom of the part that apps don't cover with their own buttons */
  top: number; bot: number;
  /** How much bigger words can be on a taller card */
  k: number;
  photo: Photo | null; focus: number; shade: number;
};
export const tall = (c: Ctx) => c.H > 600;
export function cover(p: Photo, x: number, y: number, w: number, h: number, focus: number) {
  const s = Math.max(w / p.w, h / p.h), pw = p.w * s, ph = p.h * s, i = id();
  return `<clipPath id="${i}">${R(x, y, w, h, 0, "#000")}</clipPath><image href="${esc(p.href)}" x="${n(x - (pw - w) * (pw > w + 1 ? focus : 0.5))}" y="${n(y - (ph - h) * focus)}" width="${n(pw)}" height="${n(ph)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${i})"/>`;
}
/** The card's ground: its colour, or a photo with the shade that keeps words readable */
export const ground = (c: Ctx, f = c.t.bg) => c.photo ? cover(c.photo, 0, 0, W, c.H, c.focus) + `<rect width="${W}" height="${c.H}" fill="${shadeOf(c.t)}" opacity="${n(c.shade)}"/>` : `<rect width="${W}" height="${c.H}" fill="${f}"/>`;
/** The dark that shades a photo: the theme's own, pushed nearly to black */
export const shadeOf = (t: Theme) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(t.pupil.slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, "0")).join("");
/** Room for a comma's tail under a number of this size */
export const dip = (e: Entry, s: number) => (e.v.includes(",") ? s * 0.1 : 0);
/** "days since" above the thing itself */
export function words(e: Entry, x: number, max: number, o: Ink & { lines?: number; small?: number; maxH?: number; lead?: string }) {
  const lead = o.lead ?? e.lead, top = o.small ?? Math.max(12, o.s * 0.56), b = block(e.t, x, max, { ...o, lines: o.lines ?? 3, maxH: (o.maxH ?? 1e9) - (lead ? top * 1.18 : 0) });
  // Never larger than the thing it introduces
  const small = b.n ? Math.min(top, b.size * 0.92) : top, hl = lead ? small * 1.18 : 0, l = block(lead, x, max, { ...o, s: small, lines: 1, x: 'opacity=".85"' });
  return { h: hl + b.h, w: Math.max(l.w, b.w), at: (top: number) => l.at(top) + b.at(top + hl) };
}
