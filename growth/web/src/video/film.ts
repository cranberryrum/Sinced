// Turns a script into a film: which shot is on when, and what any moment looks like.
// Every frame is drawn from the time alone, so the preview and the saved file are the same.
import type { Act, Rec } from "../../../shared/schema.ts";
import { block, commas, count, files, fit, id, mark, n, pattern, R, T, THEMES, todayIs, W, width, type Theme } from "../cards/kit.ts";
import { DRAW, type Eye } from "./cast.ts";

export const H = 640, FPS = 30;
type Piece = Pick<Rec<"content">, "beats" | "video" | "scheduled_for" | "published_on">;
export type Scene = { act: Act; say: string; start: number; len: number };
export type Film = { scenes: Scene[]; total: number; n: number; cast: keyof typeof DRAW; t: Theme; sound: boolean };

const ENDING = "The Sinced app keeps count. Sinced, with a d.";
/** "3–5s" is two seconds. With no times, long enough to read */
function length(label: string, say: string) {
  const m = /(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/.exec(label), given = m ? +m[2]! - +m[1]! : 0;
  return given > 0 ? Math.min(12, Math.max(1, given)) : Math.min(6, 1.2 + say.split(/\s+/).filter(Boolean).length * 0.3);
}
/** The number on the day it goes out, not the day it was made */
export const numberOf = (c: Piece) => (c.video?.from ? count(c.video.from, c.published_on ?? c.scheduled_for ?? todayIs(), "day") : c.video?.number ?? 0);
/** A shot's words with the number in them */
export const filled = (c: Piece, say: string) => (c.video ? say.replaceAll("{n}", commas(numberOf(c))) : say);

export function film(c: Piece): Film {
  const v = c.video!, beats = c.beats.filter((b) => b.say.trim() || b.act);
  const all = beats.some((b) => b.act === "app") ? beats : [...beats, { label: "", say: ENDING, act: "app" as const }];
  let at = 0;
  const scenes = all.map((b) => { const len = length(b.label, b.say), s = { act: b.say.includes("{n}") ? "count" as const : b.act === "count" ? "" as const : b.act ?? "", say: b.say.trim(), start: at, len }; at += len; return s; });
  return { scenes, total: at, n: numberOf(c), cast: v.cast, t: THEMES[v.theme], sound: v.sound };
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const out = (x: number) => 1 - (1 - clamp(x)) ** 3, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Past the mark, then back to it */
const spring = (s: number) => (s <= 0 ? 0 : 1 - Math.exp(-7 * s) * Math.cos(11 * s));
const FLOOR = 512, ROLL = 1.1;
export const rolled = (f: Film, s: Scene, at: number) => (s.start === 0 ? f.n : Math.round(f.n * (1 - (1 - clamp(at / ROLL)) ** 4)));

/** Words arrive one after another. On the very first shot they're already there, so the cover can be read */
function title(say: string, top: number, max: number, size: number, f: string, at: number, still: boolean, lines = 4) {
  const b = block(say, W / 2, 304, { s: size, w: 700, f, a: "middle", lines, maxH: max, ls: -0.025, lh: 1.06 });
  let i = 0;
  return { h: b.h, svg: b.rows.map((row, r) => {
    const wide = (x: string) => width(x, b.size, 700, -0.025), all = wide(row);
    let done = "";
    return row.split(" ").map((word) => {
      const x = W / 2 - all / 2 + (done ? wide(done + "\u00a0") : 0), k = still ? 1 : out((at - 0.05 - i++ * 0.05) / 0.28);
      done += (done ? "\u00a0" : "") + word;
      return k <= 0 ? "" : T(x, top + b.size * (0.74 + r * 1.06) + (1 - k) * 16, word, { s: b.size, w: 700, f, ls: -0.025, x: k < 1 ? `opacity="${n(k)}"` : "" });
    }).join("");
  }).join("") };
}

export function sceneAt(f: Film, time: number) { let i = f.scenes.findIndex((s) => time < s.start + s.len); if (i < 0) i = f.scenes.length - 1; return i; }

type Stand = { x: number; y: number; s: number };
const stand = (act: Act): Stand => (act === "count" ? { x: 180, y: 556, s: 0.64 } : act === "app" ? { x: 180, y: 318, s: 0.42 } : { x: 180, y: FLOOR, s: 1 });

/** One moment, as SVG markup for a 360 by 640 space */
export function frame(f: Film, time: number, o: { style?: string; size?: number } = {}): string {
  time = clamp(time, 0, f.total - 1e-4);
  const i = sceneAt(f, time), sc = f.scenes[i]!, prev = f.scenes[i - 1], at = time - sc.start, left = sc.len - at, first = i === 0, { t } = f;
  const dark = (j: number) => j % 2 === 1, bg = (j: number) => (dark(j) ? t.deep : t.bg), ink = dark(i) || sc.act === "count" ? "#fff" : t.on;

  // Where the character stands, easing over from the last shot
  const to = stand(sc.act), from = prev ? stand(prev.act) : to, k = prev ? out(at / 0.4) : 1;
  let x = mix(from.x, to.x, k), y = mix(from.y, to.y, k), s = mix(from.s, to.s, k), sx = 1, sy = 1 + Math.sin(time * 3) * 0.012, tilt = 0;
  const eye: Eye = { dx: 0, dy: sc.act === "app" ? 0.9 : -0.25, lid: 0, big: 1 };
  if (first || sc.act === "enter") { const p = first ? 0.55 + 0.45 * spring(at + 0.02) : spring(at); y += (1 - p) * 260; }
  if (sc.act === "hop") { const u = (at % 0.62) / 0.62, on = at < 1.86; if (on) { y -= Math.sin(u * Math.PI) * 46; const land = Math.max(0, 1 - Math.min(u, 1 - u) * 9); sy *= 1 - land * 0.1; sx *= 1 + land * 0.08; } eye.big = 1.06; }
  if (sc.act === "shiver") { x += Math.sin(time * 46) * 2.6; tilt = Math.sin(time * 23) * 1.2; eye.big = 1.08; }
  if (sc.act === "look") { eye.dx = at < 0.5 ? 0 : Math.max(-1, Math.min(1, Math.sin((at - 0.5) * 3.2) * 2)); eye.dy = 0.1; tilt = eye.dx * 2.5; }
  if (sc.act === "doze") { eye.lid = clamp((at - 0.5) / 0.5); tilt = eye.lid * 5; }
  if (sc.act === "wide") { eye.big = 1 + 0.3 * spring(at); eye.dy = 0; }
  if (sc.act === "wait") eye.lid = clamp(at / 0.15);
  if (sc.act === "count") { eye.big = 1.14; eye.dy = -1; y -= Math.max(0, Math.sin(clamp((at - (first ? 0.2 : ROLL)) / 0.4) * Math.PI)) * 22; }
  if (!eye.lid) { const b = (time + 1.3) % 2.9; if (b < 0.14) eye.lid = Math.sin((b / 0.14) * Math.PI); }
  const body = `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt)}) scale(${n(s * sx * 100) / 100} ${n(s * sy * 100) / 100})">${DRAW[f.cast]({ t, k: f.scenes.length > 1 ? clamp((i + clamp(at / 0.3)) / (f.scenes.length - 2)) : 1, eye, time })}</g>`;

  const wide = (j: number) => `<rect width="${W}" height="${H}" fill="${bg(j)}"/><rect y="${FLOOR - 22}" width="${W}" height="${H - FLOOR + 22}" fill="${dark(j) ? "#000" : t.deep}" opacity="${dark(j) ? 0.22 : 0.26}"/>`;
  // The number's shot opens as a circle over the last one
  const ground = sc.act === "count" ? (() => {
    const full = pattern(t, 0, 0, W, H) + `<rect y="190" width="${W}" height="206" fill="${t.bg}"/>`, r = first ? 999 : out(at / 0.45) * 760, c = id();
    return first || at > 0.45 ? full : wide(i - 1) + `<clipPath id="${c}"><circle cx="180" cy="400" r="${n(r)}"/></clipPath><g clip-path="url(#${c})">${full}</g>`;
  })() : wide(i);

  let words = "", over = "";
  if (sc.act === "count") {
    const v = commas(rolled(f, sc, at)), big = fit(commas(f.n), 316, 168, 900, -0.05), land = first ? 0 : Math.sin(clamp((at - ROLL) / 0.3) * Math.PI) * 0.07, rest = sc.say.replace(/^.*?\{n\}\s*/, ""), cy = 256, b = title(rest, cy + big * 0.4 + 10, 92, 29, t.on, first ? 9 : at - ROLL * 0.35, first, 3), tail = f.n > 999 ? big * 0.12 : 0, h = big * 0.72;
    words = R(14, 176, 332, h + tail + b.h + 58, 36, t.bg) + `<g transform="translate(180 ${n(204 + h / 2)}) scale(${n((1 + land) * 100) / 100})">${T(0, h / 2, v, { s: big, w: 900, f: t.on, a: "middle", ls: -0.05 })}</g>` + `<g transform="translate(0 ${n(204 + h + tail + 14 - (cy + big * 0.4 + 10))})">${b.svg}</g>`;
  } else if (sc.act === "app") {
    const up = spring(at * 0.9), w = 214, ph = (w * 1500) / 690, px = 180 - w / 2, py = 660 - up * 366, c = id(), b = title(sc.say, 74, 108, 31, ink, at, false, 3);
    words = b.svg;
    over = `<g opacity="${n(clamp((at - 0.4) / 0.3))}">${mark(180, 74 + b.h + 26, ink, "middle")}</g>` + R(px - 7, py - 7, w + 14, ph + 14, 38, "#0c0c0e") + `<clipPath id="${c}">${R(px, py, w, ph, 32, "#000")}</clipPath><image href="${files.base}video/app.jpg" x="${n(px)}" y="${n(py)}" width="${w}" height="${n(ph)}" clip-path="url(#${c})"/>`;
  } else {
    const b = title(sc.say, 78, 158, 43, ink, at, first);
    words = b.svg;
    if (sc.act === "wait") { const each = sc.len / 3; words += [0, 1, 2].map((d) => { const on = clamp((at - d * each) / 0.2); return `<circle cx="${156 + d * 24}" cy="${n(78 + b.h + 28)}" r="${n(6 + Math.sin(on * Math.PI) * 3)}" fill="${ink}" opacity="${n(0.28 + 0.72 * on)}"/>`; }).join(""); }
  }
  // The old words slip away just before the cut
  const fade = i < f.scenes.length - 1 && left < 0.12 ? left / 0.12 : 1;
  const size = o.size ? `width="${W * o.size}" height="${H * o.size}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size} style="isolation:isolate">${o.style ? `<style>${o.style}</style>` : ""}${ground}${sc.act === "count" ? "" : body}<g opacity="${n(fade)}">${words}</g>${over}${sc.act === "count" ? body : ""}</svg>`;
}
