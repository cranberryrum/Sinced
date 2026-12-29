// Every template: what it's for, what you can fill in, and what it starts with.
import * as counters from "./counters.ts";
import { after, commas, count, FORMATS, isDay, THEMES, todayIs, UNITS, W, type Ctx, type Entry, type Format, type Photo, type ThemeName, type Unit } from "./kit.ts";
import * as posters from "./posters.ts";

export type Point = { n: string; title: string; text: string };
/** One flat shape for every template, so a saved card opens again whatever it was made with */
export type Params = {
  theme: ThemeName; format: Format;
  label: string; join: string; unit: Unit; number: number; /** When set, the number is counted from here */ start: string | null;
  top: string; title: string; note: string; points: Point[];
  a: number; a_label: string; b: number; b_label: string; total: number;
  photo: (Photo & { file: string }) | null; shade: number; focus: number;
  /** On a photo: keep the words in its top part, so whatever stands below stays in view */ place: "top" | "all";
};
export type Field = "label" | "count" | "join" | "top" | "title" | "note" | "points" | "versus" | "total" | "day";
export const GROUPS = { days: "Days since", love: "Relationships", memory: "Looking back", wins: "Achievements", funny: "Funny because true", stats: "Statistics", product: "Announcements", campaign: "Campaigns" } as const;
export type Group = keyof typeof GROUPS;
export type Template = {
  id: string; name: string; group: Group; about: string; fields: Field[]; photo?: boolean; start: Partial<Params>;
  /** Field names in this template's own words */
  names?: Partial<Record<Field, string>>;
  slides?: (p: Params) => string[]; draw: (p: Params, c: Ctx, e: Entry, slide: number) => string;
};
const face = (f: counters.Face) => (_p: Params, c: Ctx, e: Entry) => f(e, c);
const counter = (id: string, name: string, group: Group, about: string, f: counters.Face, start: Partial<Params>, photo = false): Template => ({ id, name, group, about, fields: ["label", "count"], photo, start, draw: face(f) });

export const TEMPLATES: Template[] = [
  counter("look", "Look", "days", "The digits are the eyes. Our signature card.", counters.look, { label: "Moved to Lisbon", number: 137, theme: "waves" }, true),
  counter("classic", "Classic", "days", "The counter as it looks in the app.", counters.classic, { label: "Repotted the monstera", number: 64, theme: "clouds" }, true),
  counter("poster", "Poster", "days", "Only the number, as big as it goes.", counters.poster, { label: "Started the new job", number: 90, theme: "circles" }, true),
  counter("pile", "Pile", "days", "One little face for every day.", counters.pileUp, { label: "The puppy came home", number: 41, theme: "blooms" }),
  counter("horizon", "Horizon", "days", "The app icon’s glow, over the dark.", counters.horizon, { label: "Moved in", number: 365, theme: "steps" }),
  counter("spiral", "Spiral", "days", "The sentence winds in to the number.", counters.spiral, { label: "Last flight", number: 212, theme: "puffs" }),
  counter("riso", "Riso", "days", "Two grainy inks, printed slightly out of line.", counters.riso, { label: "Learned to swim", number: 23, theme: "mosaic" }),
  counter("together", "Together", "love", "Two of them, and the number they share.", counters.together, { label: "We met", number: 1000, theme: "eyes" }),
  counter("bracelet", "Bracelet", "love", "Friendship beads. The words are strung on.", counters.bracelet, { label: "We became flatmates", number: 730, theme: "puffs" }),
  counter("rewind", "Rewind", "memory", "A tape of it. The reels are eyes.", counters.rewind, { label: "The first iPhone went on sale", number: 0, start: "2007-06-29", theme: "mosaic" }),
  counter("postage", "Postage", "memory", "A stamp, postmarked today. Takes a photo.", counters.postage, { label: "The big trip", number: 503, theme: "waves" }, true),
  counter("rings", "Rings", "memory", "Like a tree: one ring for every day.", counters.rings, { label: "Planted the lemon tree", number: 48, theme: "clouds" }),
  counter("rosette", "Rosette", "wins", "Pinned on whoever did it.", counters.rosette, { label: "Started learning Portuguese", number: 100, theme: "blooms" }),
  counter("bloom", "Bloom", "wins", "A flower that grows a petal a day.", counters.bloom, { label: "Started running", number: 30, theme: "eyes" }),
  counter("receipt", "Receipt", "wins", "The run, itemised like shopping.", counters.receipt, { label: "Started writing every day", number: 112, theme: "mosaic" }),
  { id: "sign", name: "Sign", group: "funny", about: "The board from every workplace, for everything else.", photo: true, fields: ["top", "count", "join", "label"], names: { top: "Across the top", label: "What hasn’t happened", join: "Before that" }, start: { top: "This flat has gone", number: 3, join: "without", label: "anyone asking where the scissors are", theme: "mosaic" }, draw: posters.sign },
  counter("side-eye", "Side-eye", "funny", "Pretending not to look at the number.", counters.sideEye, { label: "I said I’d change the sheets", number: 19, theme: "puffs" }),
  { id: "versus", name: "To scale", group: "stats", about: "Two amounts as circles, in true proportion.", fields: ["title", "versus"], names: { title: "Headline" }, start: { title: "A million seconds is 12 days. A billion is nearly 32 years.", a: 11574, a_label: "days: a billion seconds", b: 12, b_label: "days: a million seconds", theme: "circles" }, draw: posters.versus },
  { id: "eyes", name: "Open eyes", group: "stats", about: "An eye for every day, open once it has been.", fields: ["title", "count", "total"], names: { title: "What it shows", total: "Out of" }, start: { title: "days of 2027 are gone after 10 April", number: 100, total: 365, theme: "steps" }, draw: posters.openEyes },
  { id: "fact", name: "Fact", group: "stats", about: "Something true, said large, with its source.", photo: true, fields: ["title", "note"], names: { title: "The fact", note: "Source, or how you worked it out" }, start: { title: "You turn 10,000 days old at 27. Nobody tells you.", note: "10,000 ÷ 365.25 is 27.4 years", theme: "blooms" }, draw: posters.fact },
  { id: "widget", name: "Widget", group: "product", about: "A counter as a widget, and one thing to say about it.", fields: ["title", "note", "label", "count"], names: { title: "Headline", note: "Smaller line" }, start: { title: "Pick a moment. Keep the number.", note: "It sits on your Home Screen", label: "The dentist", number: 214, theme: "mosaic" }, draw: posters.widget },
  { id: "news", name: "What’s new", group: "product", about: "Up to five things, one line each.", fields: ["title", "points"], names: { title: "Headline", points: "What’s new" }, start: { title: "Small app, big numbers", points: [{ n: "", title: "Eight patterns, or your own photo", text: "" }, { n: "", title: "Widgets for your Home and Lock Screen", text: "" }, { n: "", title: "No account and no ads", text: "" }], theme: "waves" }, draw: posters.news },
  { id: "guess", name: "Guess, then see", group: "campaign", about: "Two cards. Eyes shut on the question, open on the answer.", photo: true, fields: ["title", "note", "label", "count"], names: { title: "The question", note: "The nudge", label: "The answer is about" }, start: { title: "How long since you changed your toothbrush?", note: "Guess first", label: "A new toothbrush", number: 164, theme: "blooms" }, slides: () => ["Question", "Answer"], draw: posters.guess },
  { id: "carousel", name: "Carousel", group: "campaign", about: "A set to swipe. Someone sits across every join.", photo: true, fields: ["title", "points", "note"], names: { title: "Cover", points: "Slides", note: "Last slide" }, start: { title: "Ordinary things worth counting", note: "What would yours be?", points: [{ n: "137", title: "days since moving to Lisbon", text: "Long enough to have a usual at the bakery." }, { n: "41", title: "days since the puppy came home", text: "And since anyone slept past six." }, { n: "19", title: "days since the sheets were changed", text: "It felt like a week." }], theme: "waves", format: "4:5" }, slides: (p) => ["Cover", ...p.points.map((_, i) => `Slide ${i + 1}`), "Last"], draw: posters.carousel },
  { id: "start", name: "Start date", group: "campaign", about: "A page off the calendar. A day to start from.", fields: ["day", "title"], names: { title: "The invitation" }, start: { start: "2027-01-01", title: "Pick one thing. Count from here.", theme: "circles" }, draw: posters.startDate },
];
export const find = (id: string) => TEMPLATES.find((t) => t.id === id);

const DEFAULTS: Params = { theme: "waves", format: "1:1", label: "", join: "since", unit: "day", number: 0, start: null, top: "", title: "", note: "", points: [], a: 0, a_label: "", b: 0, b_label: "", total: 365, photo: null, shade: 0.45, focus: 0.5, place: "top" };
export const LIMIT = { label: 64, join: 24, top: 60, title: 160, note: 120, point: 90, text: 160, number: 99999 } as const;
/** Turns anything (a saved record, an older version, a link) into params a card can be drawn from */
export function clean(raw: unknown, base: Partial<Params> = {}): Params {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, d = { ...DEFAULTS, ...base };
  // Control characters and text-direction tricks go; so does anything past the limit
  const str = (v: unknown, or: string, max: number) => (typeof v === "string" ? [...v.toWellFormed().replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF\uFFFE\uFFFF]/g, "")].slice(0, max).join("") : or);
  const num = (v: unknown, or: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
  const pick = <T extends string>(v: unknown, set: object, or: T) => (typeof v === "string" && Object.hasOwn(set, v) ? (v as T) : or);
  const ph = r.photo as Record<string, unknown> | null | undefined;
  return {
    theme: pick(r.theme, THEMES, d.theme), format: pick(r.format, FORMATS, d.format), unit: UNITS.includes(r.unit as Unit) ? (r.unit as Unit) : d.unit,
    label: str(r.label, d.label, LIMIT.label), join: str(r.join, d.join, LIMIT.join), top: str(r.top, d.top, LIMIT.top), title: str(r.title, d.title, LIMIT.title), note: str(r.note, d.note, LIMIT.note),
    number: Math.floor(num(r.number, d.number, 0, LIMIT.number)), start: r.start === null ? null : isDay(r.start) ? r.start : d.start,
    points: (Array.isArray(r.points) ? r.points : d.points).slice(0, 8).map((p) => ({ n: str(p?.n, "", 10), title: str(p?.title, "", LIMIT.point), text: str(p?.text, "", LIMIT.text) })),
    a: num(r.a, d.a, 0, 1e9), b: num(r.b, d.b, 0, 1e9), a_label: str(r.a_label, d.a_label, 60), b_label: str(r.b_label, d.b_label, 60), total: num(r.total, d.total, 1, 1000),
    photo: ph && typeof ph.file === "string" && /^[\w-]+\.(png|jpg|webp)$/.test(ph.file) ? { file: ph.file, href: `/api/files/${ph.file}`, w: num(ph.w, 1080, 1, 2e4), h: num(ph.h, 1080, 1, 2e4) } : null,
    shade: num(r.shade, d.shade, 0, 0.9), focus: num(r.focus, d.focus, 0, 1), place: r.place === "all" || r.place === "top" ? r.place : d.place,
  };
}
export function entry(p: Params, today = todayIs()): Entry {
  const x = Math.min(LIMIT.number, p.start ? count(p.start, today, p.unit) : p.number), word = x === 1 ? p.unit : p.unit + "s";
  let start = p.start ?? today;
  if (!p.start) { const d = new Date(today + "T12:00:00Z"); if (p.unit === "day") d.setUTCDate(d.getUTCDate() - x); else if (p.unit === "week") d.setUTCDate(d.getUTCDate() - 7 * x); else if (p.unit === "month") d.setUTCMonth(d.getUTCMonth() - x); else d.setUTCFullYear(d.getUTCFullYear() - x); start = isNaN(+d) || d.getUTCFullYear() < 1 ? today : d.toISOString().slice(0, 10); }
  return { n: x, v: commas(x), unit: p.unit, word, lead: `${word} ${p.join}`.trim(), t: after(p.label), title: p.label.trim(), start, today };
}
export const slidesOf = (t: Template, p: Params) => t.slides?.(p) ?? [t.name];
/** What a card says, for people who can't see it */
export function spoken(t: Template, p: Params, slide = 0) {
  const e = entry(p), has = (f: Field) => t.fields.includes(f), number = `${e.v} ${e.lead} ${e.t}`.trim();
  if (t.id === "sign") return `${p.top} ${e.v} ${e.word} ${p.join} ${e.t}`.trim();
  if (t.id === "guess") return slide ? number : p.title;
  if (t.id === "carousel") { const q = p.points[slide - 1]; return !slide ? p.title : q ? `${q.n} ${q.title}. ${q.text}`.trim() : p.note; }
  if (t.id === "eyes") return `${e.v} of ${p.total} ${p.title}`;
  if (t.id === "versus") return `${p.title}. ${commas(p.a)} ${p.a_label}, ${commas(p.b)} ${p.b_label}`;
  return [has("title") && p.title, has("note") && p.note, has("points") && p.points.map((q) => q.title).join(", "), has("count") && number].filter(Boolean).join(". ");
}
/** Cards whose words can move clear of the photo. A stamp frames its photo, a sign covers it, and a carousel already starts at the top */
export const placed = (t: Template) => !!t.photo && !["postage", "sign", "carousel"].includes(t.id);
/** The card as SVG markup. Everything typed is escaped on the way in */
export function svg(t: Template, p: Params, slide = 0, o: { style?: string; size?: number } = {}): string {
  const H = FORMATS[p.format].h, c: Ctx = { H, t: THEMES[p.theme], themeName: p.theme, top: H === 640 ? 78 : H === 450 ? 32 : 26, bot: H === 640 ? 552 : H - 22, k: H === 640 ? 1.22 : H === 450 ? 1.1 : 1, photo: t.photo ? p.photo : null, focus: p.focus, shade: p.shade };
  if (c.photo && placed(t) && p.place === "top") c.bot = c.top + (c.bot - c.top) * 0.57;
  if (c.photo && t.id !== "postage") c.t = { ...c.t, on: "#fff" };
  const size = o.size ? `width="${W * o.size}" height="${H * o.size}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size} style="isolation:isolate">${o.style ? `<style>${o.style}</style>` : ""}${t.draw(p, c, entry(p), slide)}</svg>`;
}
