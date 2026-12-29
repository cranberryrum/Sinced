// Cards made of words more than numbers: signs, facts, announcements, campaigns.
import { lids } from "./counters.ts";
import { block, C, commas, crowd, eyes, fit, ground, INK, lookers, mark, n, oval, pattern, R, say, T, tall, THEME_NAMES, THEMES, W, width, words, type Ctx, type Entry } from "./kit.ts";
import type { Params } from "./templates.ts";

type Draw = (p: Params, c: Ctx, e: Entry, slide: number) => string;
const dark = (c: Ctx) => (c.themeName === "steps" ? "#1F1F24" : c.t.deep);

/** The board every workplace has, for everything else */
export const sign: Draw = (p, c, e) => {
  const x = 22, w = 316, top = p.top ? block(p.top, 180, w - 44, { s: 23 * c.k, f: "#fff", a: "middle", lines: 2, maxH: 56 * c.k, w: 700 }) : null, band = top ? top.h + 32 : 26;
  const d = [...(e.n < 10 ? `0${e.n}` : String(e.n))], g = 8, dw = Math.min(92 * c.k, (w - 48 - g * (d.length - 1)) / d.length), dh = Math.min(dw * 1.36, 126 * c.k), l = words(e, 180, w - 44, { s: 24 * c.k, f: INK, a: "middle", lines: 4, maxH: 108 * c.k, lead: p.join === "since" ? e.lead : `${e.word} ${p.join}`.trim() }), h = band + 20 + dh + 16 + l.h + 24, y = Math.max(16, ((tall(c) ? c.top : 0) + c.bot - 22 - h) / 2 + (tall(c) ? 0 : 5)), x0 = 180 - (dw * d.length + g * (d.length - 1)) / 2, dy = y + band + 20;
  const bolt = (bx: number, by: number) => C(bx, by, 4.5, "#fff", 'opacity=".55"');
  return ground(c) + R(x, y + 5, w, h, 26, "#000", 'opacity=".18"') + R(x, y, w, h, 26, "#fff") + `<path d="M${x} ${n(y + band)}V${n(y + 26)}a26 26 0 0 1 26 -26H${x + w - 26}a26 26 0 0 1 26 26V${n(y + band)}Z" fill="${c.t.pupil}"/>` + bolt(x + 16, y + 16) + bolt(x + w - 16, y + 16) + (top?.at(y + 16) ?? "")
    + d.map((ch, i) => { const dx = x0 + i * (dw + g), s = Math.min(dw * 1.12, dh * 0.92); return R(dx, dy, dw, dh, 16, c.t.onPaper) + T(dx + dw / 2, dy + dh / 2 + s * 0.36, ch, { s, w: 700, f: c.themeName === "puffs" || c.themeName === "eyes" ? "#fff" : c.t.on, a: "middle" }) + `<path d="M${n(dx)} ${n(dy + dh / 2)}h${n(dw)}" stroke="#000" stroke-opacity=".22" stroke-width="2"/>`; }).join("") + l.at(dy + dh + 16) + mark(180, c.bot, c.photo ? "#fff" : c.t.on, "middle");
};

/** A page off the calendar: a date to start from */
export const startDate: Draw = (p, c, e) => {
  const day = p.start ?? e.today, x = 44, w = 272, title = block(p.title, 180, 312, { s: 29 * c.k, f: c.t.on, a: "middle", lines: 2, maxH: 72 * c.k }), top = c.bot - 28 - title.h, y = c.top + 12, top1 = `${say(day, { weekday: "long" })}, ${say(day, { month: "long" })}`, h = Math.min(top - 32 - y, w * 1.24), at = y + Math.max(0, (top - 32 - y - h) / 2), s = Math.min(fit(String(Number(day.slice(8))), 210, 320, 700, -0.05), (h - 56) * 0.98), num = String(Number(day.slice(8)));
  return ground(c) + [3, 2, 1].map((k) => R(x + k * 6, at + k * 5, w - k * 12, h, 22, ["", "#fff", "#EDEBE7", "#DBD8D2"][k]!)).join("") + R(x, at, w, h, 22, "#fff") + `<path d="M${x} ${n(at + 54)}V${n(at + 22)}a22 22 0 0 1 22 -22H${x + w - 22}a22 22 0 0 1 22 22V${n(at + 54)}Z" fill="${c.t.pupil}"/>` + T(180, at + 35, top1, { s: fit(top1, w - 40, 19), f: "#fff", a: "middle" })
    + [92, 268].map((k) => R(k - 6, at - 14, 12, 32, 6, c.t.pop)).join("") + T(180 - s * 0.025, at + 54 + (h - 54) / 2 + s * 0.36, num, { s, w: 700, f: c.t.onPaper, a: "middle", ls: -0.05 }) + title.at(top) + mark(180, c.bot, c.t.on, "middle");
};

/** Two amounts as circles whose areas are in true proportion */
export const versus: Draw = (p, c) => {
  const [big, small] = p.a >= p.b ? [{ n: p.a, l: p.a_label }, { n: p.b, l: p.b_label }] : [{ n: p.b, l: p.b_label }, { n: p.a, l: p.a_label }];
  const head = block(p.title, 24, 312, { s: 29 * c.k, f: c.t.on, lines: 3, maxH: 100 * c.k }), y = c.top + head.h + 14, foot = c.bot - 30, ratio = big.n > 0 ? Math.sqrt(small.n / big.n) : 1;
  const face = (x: number, yy: number, r: number, it: typeof big, f: string, ink: string) => { const num = commas(it.n), s = fit(num, r * 1.42, r * 0.62, 700, -0.04), l = block(it.l, x, r * 1.36, { s: Math.min(21, r * 0.2 + 3), f: ink, a: "middle", lines: 2, maxH: r * 0.5 }); return C(x, yy, r, f) + eyes(x, yy - r * 0.52, r * 0.3, ink) + T(x - s * 0.02, yy + s * 0.34 + r * 0.03, num, { s, w: 700, f: ink, a: "middle", ls: -0.04 }) + l.at(yy + r * 0.12 + s * 0.4); };
  const top = ground(c) + head.at(c.top) + mark(24, c.bot, c.t.on);
  // Both big enough to hold their own words: side by side on the same ground
  const both = Math.min(312 / (2 + 2 * ratio), (foot - y) / 2);
  if (both * ratio >= 44) return top + face(336 - both, foot - both, both, big, c.t.pop, c.t.onPop) + face(24 + both * ratio, foot - both * ratio, both * ratio, small, c.t.pale, dark(c));
  if (c.H > 400) {
    const r = Math.min(156, (foot - y - 58) / 2), r2 = r * ratio, by = foot - Math.max(20, r2), s = 34 * c.k, num = commas(small.n), at = 24 + r2 * 2 + 14, w = width(num, s, 700, -0.04), l = block(small.l, at + w + 12, 324 - at - w, { s: 17 * c.k, f: c.t.on, lines: 2 });
    return top + face(180, y + r + (foot - 58 - y - 2 * r) / 2, r, big, c.t.pop, c.t.onPop) + C(24 + r2, by, r2, c.t.pale) + T(at, by + s * 0.36, num, { s, w: 700, f: c.t.on, ls: -0.04 }) + l.at(by - l.h / 2);
  }
  const r = Math.min(104, (foot - y) / 2), r2 = r * ratio, side = 312 - 2 * r - 8, l = block(small.l, 24, side, { s: 16, f: c.t.on, lines: 3, maxH: 50 }), num = commas(small.n), at = 24 + 2 * r2 + 8, s = fit(num, 24 + side - at, 38, 700, -0.04), mid = foot - l.h - 8 - Math.max(r2, s * 0.36);
  return top + face(336 - r, foot - r, r, big, c.t.pop, c.t.onPop) + C(24 + r2, mid, r2, c.t.pale) + l.at(foot - l.h) + T(at, mid + s * 0.36, num, { s, w: 700, f: c.t.on, ls: -0.04 });
};

/** An eye for every day: open once it has been */
export const openEyes: Draw = (p, c, e) => {
  const all = Math.max(1, Math.min(1000, Math.round(p.total))), k = Math.min(e.n, all), score = `${commas(k)} of ${commas(all)}`, s = fit(score, 312, 62 * c.k, 600, -0.04), w = block(p.title || `${e.lead} ${e.t}`.trim(), 24, 312, { s: 22 * c.k, f: c.t.on, lines: 2, maxH: 64 * c.k }), y1 = c.top + s * 0.72 + 12 + w.h + 18, y2 = c.bot - 26, room = y2 - y1;
  let cols = 1; while (312 / cols * 1.42 * Math.ceil(all / cols) > room) cols++;
  const px = 312 / cols, py = Math.min(px * 1.62, room / Math.ceil(all / cols)); let o = "";
  for (let i = 0; i < all; i++) { const x = 24 + px * (i % cols) + px / 2, y = y1 + py * Math.floor(i / cols) + py / 2, ew = px * 0.62, eh = Math.min(py * 0.74, ew * 1.5), open = i < k; o += open ? oval(x, y, ew, eh, i === k - 1 ? "#fff" : c.t.pop) : R(x - ew / 2, y + eh * 0.1, ew, Math.max(1.6, eh * 0.16), eh * 0.08, c.t.on, 'opacity=".42"'); }
  return ground(c) + T(24 - s * 0.03, c.top + s * 0.72, score, { s, f: c.t.on, ls: -0.04 }) + w.at(c.top + s * 0.72 + 12) + o + mark(24, c.bot, c.t.on) + T(336, c.bot, `${Math.round((k / all) * 100)}%`, { s: 14, f: c.t.on, a: "end" });
};

/** Something true, said large, with its source */
export const fact: Draw = (p, c) => {
  const heads = tall(c) ? 250 : c.H > 400 ? 132 : 92, end = c.H - heads - 16, src = block(p.note, 24, 312, { s: 13 * c.k, w: 500, f: c.t.on, lines: 2, ls: 0, x: 'opacity=".85"' }), y = c.top - 4;
  const b = block(p.title, 24, 314, { s: 56 * c.k, w: 700, f: c.t.on, lines: 6, ls: -0.03, lh: 1, maxH: (c.photo ? c.bot - 34 : end) - y - (src.h ? src.h + 12 : 0) });
  return ground(c) + b.at(y) + src.at(y + b.h + 12) + (c.photo ? "" : crowd(c.t, c.H, heads)) + mark(24, c.bot, c.t.on);
};

/** The counter as a widget, and what's new about it */
export const widget: Draw = (p, c, e) => {
  const f = dark(c), head = block(p.title, 180, 312, { s: 31 * c.k, f, a: "middle", lines: 3, maxH: 104 * c.k, lh: 1.04 }), note = block(p.note, 180, 300, { s: 15 * c.k, w: 500, f, a: "middle", lines: 2, ls: 0 }), y = c.top + head.h + 8 + note.h + (note.h ? 20 : 12), room = c.bot - 32 - y, a = Math.min(room, 248), at = y + (room - a) / 2, x = 180 - a / 2, s = fit(e.v, a * 0.7, a * 0.44, 600, -0.05), l = words(e, x + a * 0.11, a * 0.68, { s: a * 0.088, f: c.t.on, lines: 3, small: a * 0.07, maxH: a * 0.3 }), h = s * 0.72 + a * 0.05 + l.h, ty = at + (a - h) / 2, i = `w${Math.round(a)}${c.themeName}${c.H}`, pw = Math.max(l.w, width(e.v, s, 600, -0.05)) + a * 0.13;
  return `<rect width="360" height="${c.H}" fill="${c.t.pale}"/>` + head.at(c.top) + note.at(c.top + head.h + 8) + `<clipPath id="${i}">${R(x, at, a, a, a * 0.17, "#000")}</clipPath><g clip-path="url(#${i})">${pattern(c.t, x, at, a, a)}</g>` + R(x + a * 0.05, ty - a * 0.075, pw, h + a * 0.13, a * 0.1, c.t.bg) + T(x + a * 0.11 - s * 0.03, ty + s * 0.72, e.v, { s, f: c.t.on, ls: -0.05 }) + l.at(ty + s * 0.72 + a * 0.05) + mark(180, c.bot, f, "middle");
};

/** What's new, one line each */
export const news: Draw = (p, c) => {
  const head = block(p.title, 24, 312, { s: 46 * c.k, w: 700, f: c.t.on, lines: 2, ls: -0.035, lh: 1, maxH: 100 * c.k }), rows = p.points.slice(0, 5), y = c.top + head.h + 20, room = c.bot - 30 - y, each = Math.min(78 * c.k, room / Math.max(1, rows.length)), y0 = y + (tall(c) ? 0 : Math.max(0, (room - each * rows.length) / 2));
  return ground(c) + head.at(c.top) + rows.map((r, i) => { const t = block(r.title, 88, 226, { s: 19 * c.k, f: c.t.onPop, lines: 2, maxH: each - 18 }), top = y0 + i * each, h = each - 8; return R(24, top, 312, h, Math.min(26, h / 2), c.t.pop) + lookers(56, top + h / 2, Math.min(30, h * 0.56), c.t.pupil, [1, 0.4, 1, 0, 0.7][i]!, [0, 1, -0.6, 0.9, 0.2][i]!) + t.at(top + (h - t.h) / 2 + 1); }).join("") + mark(24, c.bot, c.t.on);
};

/** Guess, then see: eyes shut on the question, open on the answer */
export const guess: Draw = (p, c, e, slide) => {
  if (slide) { const w = words(e, 180, 304, { s: 27 * c.k, f: c.t.on, a: "middle", lines: 3, small: 15 * c.k, maxH: 118 * c.k }), top = c.bot - 30 - w.h; return ground(c) + lids(String(e.n), c, c.top, top - 16) + w.at(top) + mark(180, c.bot, c.t.on, "middle"); }
  const q = block(p.title, 180, 314, { s: 32 * c.k, f: c.t.on, a: "middle", lines: 4, maxH: (c.H > 400 ? 142 : 96) * c.k, lh: 1.05 }), note = block(p.note, 180, 250, { s: 15 * c.k, f: c.t.onPop, a: "middle", lines: 1 }), chip = note.h ? note.h + 20 : 0, top = c.bot - 32 - chip - (chip ? 14 : 0) - q.h;
  // Short of room, the question goes without its eyes rather than with tiny ones
  return ground(c) + (top - 18 - c.top < 70 ? "" : lids("??", c, c.top, top - 18, true)) + q.at(top) + (chip ? R(180 - note.w / 2 - 20, c.bot - 32 - chip, note.w + 40, chip, chip / 2, c.t.pop) + note.at(c.bot - 32 - chip + 11) : "") + mark(180, c.bot, c.t.on, "middle");
};

/** A set to swipe. Someone sits across every join, looking at the next one */
export const carousel: Draw = (p, c, _e, slide) => {
  const last = slide === p.points.length + 1, turn = (i: number) => { const at = THEME_NAMES.indexOf(c.themeName); return THEMES[THEME_NAMES[(at + i * 3) % THEME_NAMES.length]!]; }, t = turn(slide), m = { ...c, t };
  const who = (x: number, th: typeof t, flip: number) => { const r = tall(c) ? 96 : 74, y = c.H - (tall(c) ? 150 : 78); return R(x - r, y - r, 2 * r, c.H, r, th.pop) + lookers(x, y - r * 0.12, r * 0.78, th.pupil, last ? 0 : flip, last ? -0.9 : 0.1); };
  const folk = (last ? "" : who(W, t, 1)) + (slide ? who(0, turn(slide - 1), 1) : "");
  const left = 24, room = c.H - (tall(c) ? 268 : 168) - c.top;
  if (!slide || last) {
    const b = block(last ? p.note : p.title, left, 312, { s: (last ? 42 : 56) * c.k, w: 700, f: t.on, lines: 5, ls: -0.035, lh: 1, maxH: room });
    return ground(m) + b.at(c.top) + folk + (last ? mark(336, c.bot, t.on, "end") : mark(24, c.bot, t.on));
  }
  const pt = p.points[slide - 1]!, num = pt.n, s = num ? fit(num, 312, 128 * c.k, 700, -0.05) : 0, title = block(pt.title, left, 312, { s: (num ? 28 : 44) * c.k, f: t.on, lines: 3, ls: -0.02, maxH: Math.max(40, (room - s * 0.72) * 0.62) }), body = block(pt.text, left, 300, { s: 17 * c.k, w: 500, f: t.on, lines: 4, ls: 0, lh: 1.25, maxH: Math.max(20, room - s * 0.72 - title.h - 30) }), y1 = c.top + s * 0.72 + (s ? 18 : 0);
    return ground({ ...m, photo: null }) + (s ? T(left - s * 0.03, c.top + s * 0.72, num, { s, w: 700, f: t.on, ls: -0.05 }) : "") + title.at(y1) + body.at(y1 + title.h + 12) + folk + T(W / 2, c.bot, `${slide} of ${p.points.length}`, { s: 13, f: t.on, a: "middle", x: 'opacity=".85"' });
};
