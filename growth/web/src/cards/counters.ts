// The counter cards: a number, and what it's been since. The first seven are in
// the app (design-explorations/share-cards); here each also fills a 4:5 and a 9:16.
import { block, C, commas, cover, dip, esc, eyes, fit, GREY, ground, id, INK, lookers, mark, n, oval, pattern, R, rng, say, shift, T, tall, W, width, words, type Ctx, type Entry } from "./kit.ts";

export type Face = (e: Entry, c: Ctx) => string;
const P = Math.PI;
/** One mark per day while they can be told apart, then weeks, then months */
function marks(e: Entry, cap: number) {
  const days = e.unit === "day" ? e.n : 0;
  if (e.unit !== "day" || days <= cap) return { k: Math.min(cap, Math.max(1, e.n)), u: e.unit };
  return days / 7 <= cap ? { k: Math.floor(days / 7), u: "week" } : days / 30.44 <= cap ? { k: Math.floor(days / 30.44), u: "month" } : { k: Math.min(cap, Math.floor(days / 365.25)), u: "year" };
}
const each = (m: { k: number; u: string }, thing: string) => (m.k === 1 ? `The first ${thing}` : `One ${thing} for every ${m.u}`);
const semi = (f: string, s = 12) => ({ s, w: 500 as const, f, lines: 1, x: 'opacity=".85"' });

/** Each digit is the pupil of an eye */
export const look: Face = (e, c) => {
  const w = words(e, 180, 304, { s: 27 * c.k, f: c.t.on, a: "middle", lines: 3, small: 15 * c.k, maxH: 118 * c.k }), top = c.bot - 30 - w.h;
  return ground(c) + lids(String(e.n), c, c.top, top - 16) + w.at(top) + mark(180, c.bot, c.t.on, "middle");
};
/** The row of eyes on its own. shut draws them closed, as many as there are characters */
export function lids(digits: string, c: Ctx, y1: number, y2: number, shut = false) {
  const d = [...digits], g = d.length > 3 ? 8 : 10, w = Math.min(d.length < 3 ? 138 : 132, (316 - g * (d.length - 1)) / d.length, (y2 - y1) / 1.42), h = Math.min(y2 - y1, w * (tall(c) ? 1.95 : 1.74)), cy = (y1 + y2) / 2, x0 = 180 - (w * d.length + g * (d.length - 1)) / 2;
  return d.map((ch, i) => {
    const x = x0 + i * (w + g) + w / 2, side = d.length === 1 ? 0 : 1 - (2 * i) / (d.length - 1), pw = w * 0.76, ph = h * 0.74;
    if (shut) return oval(x, cy, w, h, c.t.pop) + `<path d="M${n(x - w * 0.27)} ${n(cy + h * 0.1)}q${n(w * 0.27)} ${n(w * 0.2)} ${n(w * 0.54)} 0" fill="none" stroke="${c.t.onPop}" stroke-width="${n(w * 0.07)}" stroke-linecap="round"/>`;
    const px = x + side * (w - pw) * 0.28, py = cy + (h - ph) * 0.3, s = pw * 0.92;
    return oval(x, cy, w, h, "#fff") + oval(px, py, pw, ph, c.t.pupil) + T(px, py + s * 0.355, ch, { s, w: 700, f: "#fff", a: "middle" });
  }).join("");
}

/** The counter as it sits in the app: pattern, number, words */
export const classic: Face = (e, c) => {
  const f = c.t.on, room = c.photo ? c.bot - 28 - c.top : c.H, w = words(e, 180, 270, { s: 24 * c.k, f, a: "middle", lines: 2, maxH: 74 * c.k });
  const s = fit(e.v, 304, Math.min(176 * c.k, (room - w.h - 18) / 0.84), 600, -0.05), gap = 16 + dip(e, s), h = s * 0.72 + gap + w.h, mid = c.photo ? c.top + room / 2 : c.H / 2, y = mid - h / 2, pad = 26;
  // A flat plate keeps the words off the pattern's busiest parts
  const plate = Math.max(w.w, width(e.v, s, 600, -0.05)) + pad * 2;
  return (c.photo ? ground(c) : pattern(c.t, 0, 0, W, c.H)) + (c.photo || (c.H > 400 && c.themeName !== "eyes") || tall(c) ? "" : R(180 - plate / 2, y - pad, plate, h + pad * 2 - 4, 44, c.t.bg)) + T(180 - s * 0.025, y + s * 0.72, e.v, { s, f, a: "middle", ls: -0.05 }) + w.at(y + s * 0.72 + gap)
    + (c.photo ? "" : R(180 - 46, c.bot - 20, 92, 30, 15, c.t.bg)) + mark(180, c.bot, f, "middle");
};

/** The app icon's glow, in the counter's colour */
export const horizon: Face = (e, c) => {
  const i = id(), g = c.t.glow, s = fit(e.v, 276, 140 * c.k, 600, -0.04), arc = c.H === 360 ? 70 : c.top + (tall(c) ? 74 : 66), cy = arc + 370;
  const w = words(e, 180, 290, { s: 23 * c.k, f: "#fff", a: "middle", lines: 2, maxH: 76 * c.k }), gap = 16 + dip(e, s), h = s * 0.72 + gap + w.h, y = arc + 34 + Math.max(0, (c.bot - 30 - (arc + 34) - h) / 2), base = y + s * 0.72;
  return `<defs><radialGradient id="${i}" cx="180" cy="${cy}" r="430" gradientUnits="userSpaceOnUse">${[["0", g, 0], [".12", g, 0], [".42", g, 0.16], [".66", g, 0.42], [".81", g, 1], [".862", "#fff", 0.92], [".91", g, 0.55], ["1", g, 0]].map(([o, k, a]) => `<stop offset="${o}" stop-color="${k}" stop-opacity="${a}"/>`).join("")}</radialGradient>
<linearGradient id="${i}t" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="#fff"/><stop offset=".9" stop-color="${c.t.glowText}"/></linearGradient>
<filter id="${i}g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter><filter id="${i}n"><feTurbulence baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .5 0 0 0 -.13"/></filter></defs>`
    + `<rect width="360" height="${c.H}" fill="#050506"/>` + C(180, cy, 430, `url(#${i})`) + `<rect width="360" height="${c.H}" filter="url(#${i}n)" opacity=".2" style="mix-blend-mode:overlay"/>`
    + T(180 - s * 0.02, base, e.v, { s, f: g, a: "middle", ls: -0.04, x: `filter="url(#${i}g)"` }) + T(180 - s * 0.02, base, e.v, { s, f: `url(#${i}t)`, a: "middle", ls: -0.04 })
    + w.at(base + gap) + mark(180, c.bot, "#fff", "middle");
};

/** Only the number, as big as it goes. A long one stands on its side when there's room */
export const poster: Face = (e, c) => {
  const w = words(e, 24, 300, { s: 24 * c.k, f: c.t.on, lines: 3, maxH: 100 * c.k }), top = c.bot - 26 - w.h, y1 = c.top - 8, y2 = top - 20, room = y2 - y1;
  const turn = c.bot - c.top > 320 && [...e.v].length > 2 && !(c.H < 600 && [...e.v].length < 4), f = c.photo ? "#fff" : c.t.pop;
  const s = turn ? Math.min(fit(e.v, room, 460, 900, -0.05), 330 / 0.72) : Math.min(fit(e.v, 336, 460, 900, -0.05), room / 0.72), cy = (y1 + y2) / 2;
  const fig = turn ? `<g transform="translate(180 ${n(cy)}) rotate(-90)">${T(-s * 0.025, s * 0.36, e.v, { s, w: 900, f, a: "middle", ls: -0.05 })}</g>` : T(180 - s * 0.025, cy + s * 0.36, e.v, { s, w: 900, f, a: "middle", ls: -0.05 });
  return ground(c) + fig + w.at(top) + mark(24, c.bot, c.t.on);
};

/** One little face lands for every day */
const piles = new Map<string, [number, number, number, number][]>();
function pile(k: number, floor: number, room: number) {
  const key = `${k}/${floor}/${Math.round(room)}`, had = piles.get(key);
  if (had) return had;
  const r = rng(k * 7 + 1), q = Math.min(66, Math.sqrt((W * room * (k < 12 ? 0.5 : 0.72)) / (k * P))), b: [number, number, number, number][] = [];
  for (let i = 0; i < k; i++) b.push([q + r() * (W - 2 * q), floor - q - i * q * 0.9, q * (0.86 + r() * 0.2), r() * 70 - 35]);
  for (let z = 0; z < 900; z++) {
    for (const a of b) a[1] += 1.6;
    for (let y = 0; y < 4; y++) {
      for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) { const a = b[i]!, o = b[j]!, dx = o[0] - a[0], dy = o[1] - a[1], m = a[2] + o[2]; if (Math.abs(dx) > m || Math.abs(dy) > m) continue; const d = Math.hypot(dx, dy) || 0.01; if (d < m) { const u = (m - d) / 2 / d; a[0] -= dx * u; a[1] -= dy * u; o[0] += dx * u; o[1] += dy * u; } }
      for (const a of b) { a[0] = Math.max(a[2], Math.min(W - a[2], a[0])); a[1] = Math.min(floor - a[2], a[1]); }
    }
  }
  piles.set(key, b);
  return b;
}
export const pileUp: Face = (e, c) => {
  const m = marks(e, 60), s = fit(e.v, 226, 92 * c.k, 600, -0.035), w = words(e, 22, 314, { s: 22 * c.k, f: c.t.on, lines: 2, maxH: 74 * c.k }), y = c.top + s * 0.72, gap = 12 + dip(e, s) * 0.6, under = y + gap + w.h, cs = [c.t.pop, c.t.pale, c.t.deep];
  const note = block(each(m, "face"), 22, 314, semi(c.t.on)), room = c.H - under - 30;
  return ground(c) + T(22 - s * 0.03, y, e.v, { s, f: c.t.on, ls: -0.035 }) + w.at(y + gap) + note.at(under + 5) + mark(338, c.top + 16, c.t.on, "end")
    + pile(m.k, c.H, room).map(([x, y, r, a], i) => { const f = cs[i % 3]!, g = f === c.t.deep || f === "#6E45D8" ? c.t.pale : c.themeName === "steps" ? "#1F1F24" : c.t.deep; return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(a)}) scale(${n(r / 20)})">${C(0, 0, 19.6, f)}${R(-9, -8, 7, 13, 3.5, g)}${R(2, -8, 7, 13, 3.5, g)}</g>`; }).join("");
};

/** The sentence winds in to the number */
export const spiral: Face = (e, c) => {
  const i = id(), cy = tall(c) ? (c.top + c.bot) / 2 + 6 : c.H / 2, line = `${e.v} ${e.lead} ${e.t}`.trim() + "   ", size = 22, pitch = 29, inner = 82, outer = Math.hypot(180, Math.max(cy, c.H - cy)) + 20, turns = (outer - inner) / pitch, N = Math.ceil(turns * 60);
  let p = "", len = 0;
  for (let k = 0; k <= N; k++) { const q = k / N, a = -P / 2 + q * turns * 2 * P, r = outer - q * (outer - inner); p += `${k ? "L" : "M"}${n(180 + r * Math.cos(a))} ${n(cy + r * Math.sin(a))}`; len += (r * turns * 2 * P) / N; }
  // A whole number of sentences, so it never stops mid-word
  const times = Math.max(1, Math.floor((len * 0.98) / width(line, size, 700))), extra = (len * 0.98 - times * width(line, size, 700)) / (times * line.length), s = fit(e.v, 128, 74, 600, -0.035);
  return ground(c) + `<path id="${i}" d="${p}" fill="none"/><text font-family="Allo, system-ui, sans-serif" font-weight="700" font-size="${size}" fill="${c.t.on}" letter-spacing="${n(extra)}" xml:space="preserve"><textPath href="#${i}">${esc(line.repeat(times))}</textPath></text>`
    + C(180, cy, 72, c.t.pop) + T(180 - s * 0.02, cy - 4 + s * 0.26, e.v, { s, f: c.t.onPop, a: "middle", ls: -0.035 }) + T(180, cy + 13 + s * 0.26, e.word, { s: 14, f: c.t.onPop, a: "middle" }) + mark(180, cy + 54, c.t.onPop, "middle");
};

/** Like a tree: one ring for every day */
export const rings: Face = (e, c) => {
  const m = marks(e, 52), r = rng(e.n + 4), ph = [r() * 6, r() * 6, r() * 6] as const, cx = 226, max = tall(c) ? 330 : c.H > 400 ? 268 : 214, cy = tall(c) ? 236 : c.H * 0.39;
  let o = ground(c, c.t.bg);
  for (let i = m.k; i >= 1; i--) {
    const q = max * Math.sqrt(i / m.k) * 0.55 + max * (i / m.k) * 0.45; let p = "";
    for (let a = 0; a < 72; a++) { const g = (a / 72) * 2 * P, w = q * (1 + 0.05 * Math.sin(2 * g + ph[0]) + 0.028 * Math.sin(3 * g + ph[1] + i * 0.05) + 0.012 * Math.sin(7 * g + ph[2])); p += `${a ? "L" : "M"}${n(cx + w * Math.cos(g))} ${n(cy + w * Math.sin(g))}`; }
    o += `<path d="${p}Z" fill="${i % 2 ? c.t.pop : c.t.bg}" ${i === m.k ? `stroke="${c.t.pale}" stroke-width="4"` : ""}/>`;
  }
  const s = fit(e.v, 190, 74 * c.k, 600, -0.035), w = words(e, 34, 230, { s: 19 * c.k, f: c.t.deep, lines: 3, maxH: 84 * c.k }), note = block(each(m, "ring"), 34, 190, semi(c.t.deep)), h = 18 + s * 0.72 + 12 + w.h + 8 + note.h + 14, y = c.bot + 8 - h, pw = Math.max(w.w, note.w + 94, width(e.v, s, 600, -0.035)) + 38;
  return o + R(16, y, pw, h, 26, c.t.pale) + T(34 - s * 0.03, y + 18 + s * 0.72, e.v, { s, f: c.t.deep, ls: -0.035 }) + w.at(y + 30 + s * 0.72) + note.at(y + h - 14 - note.h) + mark(16 + pw - 18, y + h - 17, c.t.deep, "end");
};

/** Two inks, printed slightly out of line */
const grains = new Map<string, string>();
function grain(color: string, H: number) {
  const key = color + H, had = grains.get(key);
  if (had) return had;
  const w = 540, h = Math.round((w * H) / W), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d")!, d = g.createImageData(w, h), r = rng(7), k = parseInt(color.slice(1), 16);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) / w, y = Math.floor(i / w) / w, q = Math.hypot(x - 0.5, y - H / W - 0.12), ink = q < 0.86 ? Math.min(1, 0.18 + (0.86 - q) * 1.25) : Math.max(0, (0.32 - y) * 0.55);
    if (r() < ink) { d.data[i * 4] = k >> 16; d.data[i * 4 + 1] = (k >> 8) & 255; d.data[i * 4 + 2] = k & 255; d.data[i * 4 + 3] = 255; }
  }
  g.putImageData(d, 0, 0);
  const url = cv.toDataURL(); grains.set(key, url); return url;
}
export const riso: Face = (e, c) => {
  const a = c.themeName === "steps" ? "#FF7A2F" : c.themeName === "eyes" ? c.t.pop : c.t.bg, b = c.themeName === "steps" ? "#2B2BD6" : c.t.deep, w = words(e, 24, 220, { s: 24 * c.k, f: c.t.pale, lines: 3, maxH: 96 * c.k });
  const bar = c.bot - Math.max(w.h, 56) - 18, s = Math.min(fit(e.v, 312, 250 * c.k, 900, -0.045), (bar - c.top) / 0.8), y = (c.top + bar) / 2 + s * 0.36;
  const plate = (dx: number, dy: number, f: string, o: string) => `<g style="mix-blend-mode:multiply">${T(180 - s * 0.02 + dx, y + dy, e.v, { s, w: 900, f, a: "middle", ls: -0.045, x: o })}</g>`;
  return `<rect width="360" height="${c.H}" fill="${c.t.pale}"/><image href="${grain(a, c.H)}" width="360" height="${c.H}"/>` + plate(4, 5, a, "") + plate(-2, -1, b, 'opacity=".92"')
    + `<rect y="${n(bar)}" width="360" height="${n(c.H - bar)}" fill="${b}"/>` + w.at(bar + 18) + mark(338, c.bot, c.t.pale, "end");
};

/** A flower that grows a petal a day */
export const bloom: Face = (e, c) => {
  const m = marks(e, 55), big = tall(c) ? 1.12 : c.H > 400 ? 1.1 : 1, max = (m.k < 8 ? 112 : 150) * big, f = [c.t.pop, c.t.pale], w = words(e, 24, 230, { s: 21 * c.k, f: "#fff", lines: 2, maxH: 64 * c.k }), soil = tall(c) ? c.bot - 14 - w.h - 22 : c.H - Math.max(78, w.h + 32), cy = tall(c) ? 262 : c.H > 400 ? 172 : 146, dirt = c.themeName === "steps" ? "#43434E" : c.t.deep;
  let o = ground(c);
  if (c.H > 400) o += `<path d="M180 ${cy}V${n(soil + 4)}" stroke="${c.t.pale}" stroke-width="13"/>` + (tall(c) ? `<path d="M180 ${n(soil - 6)}q2 -46 62 -50q-4 50 -62 50zM180 ${n(soil + 2)}q-2 -34 -48 -38q4 38 48 38z" fill="${c.t.pop}"/>` : "");
  for (let k = m.k; k >= 1; k--) { const q = Math.sqrt(k / m.k), d = 54 * big + (max - 54 * big) * q * 0.62, l = (m.k < 8 ? 46 : 40) * big * (0.62 + 0.38 * q); o += `<ellipse cx="${n(d)}" cy="0" rx="${n(l)}" ry="${n(l * 0.56)}" fill="${f[k % 2]}" stroke="${c.t.bg}" stroke-width="2" transform="translate(180 ${cy}) rotate(${n(((k * 2.399963 * 180) / P) % 360)})"/>`; }
  const s = fit(e.v, 86 * big, 58 * big, 700, -0.035), y = tall(c) ? soil + 20 : soil + (c.H - soil - w.h) / 2;
  return o + C(180, cy, 54 * big, dirt) + T(180 - s * 0.02, cy + s * 0.36, e.v, { s, w: 700, f: "#fff", a: "middle", ls: -0.035 }) + `<rect y="${n(soil)}" width="360" height="${n(c.H - soil)}" fill="${dirt}"/>` + w.at(y) + mark(338, tall(c) ? c.bot : y + w.h - 2, "#fff", "end");
};

/** The run, itemised like shopping */
function months(e: Entry, most: number): [string, string][] {
  if (e.unit !== "day" || e.n < 1) return [[`${e.word[0]!.toUpperCase()}${e.word.slice(1)}`, e.v]];
  if (e.n <= 28) { const w = Math.floor((e.n - 1) / 7); return [...Array.from({ length: w }, (_, i) => [`Week ${i + 1}`, "7"] as [string, string]), [`Week ${w + 1}, so far`, String(e.n - w * 7)]]; }
  const o: [string, string][] = []; let end = e.today, left = e.n;
  while (left > 0 && o.length < most) { const d = Math.min(left, Number(end.slice(8))); o.push([say(end, { month: "long" }), String(d)]); left -= d; end = shift(end, -Number(end.slice(8))); }
  if (left > 0) o.push(["Before that", commas(left)]);
  return o;
}
export const receipt: Face = (e, c) => {
  const w = tall(c) ? 288 : 252, x = 180 - w / 2, z = tall(c) ? 1.22 : c.H > 400 ? 1.08 : 1, l = x + 20, r = x + w - 20, top = tall(c) ? c.top : 20;
  const rule = (y: number) => `<path d="M${l} ${n(y)}H${r}" stroke="${INK}" stroke-opacity=".18"/>`, name = block(e.title, 180, w - 44, { s: 21 * z, f: INK, a: "middle", lines: 2, maxH: 50 * z });
  let y = top + 46, o = mark(180, top + 30, INK, "middle") + name.at(y); y += name.h + 4;
  const from = block(`Since ${say(e.start)}`, 180, w - 44, { s: 12.5 * z, w: 500, f: GREY, a: "middle", lines: 1 }); o += from.at(y); y += from.h + 10 * z; o += rule(y); y += 9 * z;
  const total = 56 * z, tail = total + 24 * z + 46, room = (tall(c) ? c.bot + 6 : c.H - 6) - y - tail, rows = months(e, Math.max(1, Math.min(7, Math.floor(room / (20 * z)) - 1)));
  for (const [a, b] of rows) { o += T(l, y + 14 * z, a, { s: 14 * z, w: 500, f: INK }) + T(r, y + 14 * z, b, { s: 14 * z, f: INK, a: "end", x: 'style="font-variant-numeric:tabular-nums"' }); y += 20 * z; }
  y += 6 * z; o += rule(y);
  const s = fit(e.v, 128 * z, 58 * z, 700, -0.035); o += T(l, y + total / 2 + 6, `Total ${e.word}`, { s: 15 * z, f: INK }) + T(r, y + total / 2 + s * 0.36 + 2, e.v, { s, w: 700, f: c.t.onPaper, a: "end", ls: -0.035 }); y += total + 6;
  const q = rng(e.n + 1); let bx = l; while (bx < r - 1) { const k = 1 + Math.floor(q() * 3.4); o += R(bx, y, Math.min(k, r - bx), 24 * z, 0, INK); bx += k + 1.4 + q() * 2.6; }
  y += 24 * z + 22;
  const teeth = Math.round(w / 9), step = w / teeth / 2;
  const down = c.H > 400 ? Math.max(0, ((tall(c) ? c.top + c.bot : c.H) - top - y) / 2) : 0;
  return ground(c) + `<g transform="translate(0 ${n(down)})"><path d="M${n(x)} ${top}${`l${n(step)} -6l${n(step)} 6`.repeat(teeth)}V${n(y)}${`l${n(-step)} 6l${n(-step)} -6`.repeat(teeth)}Z" fill="#fff"/>${o}</g>`;
};

/** Friendship beads, one for every day, on a loop as tall as the card */
export const bracelet: Face = (e, c) => {
  const m = marks(e, tall(c) ? 72 : 48), L = [...String(e.n), "", ...e.word.toUpperCase()], rr = 134, lw = 25, cy = (tall(c) ? (c.top + c.bot) / 2 : c.H / 2) + 2, side = tall(c) ? 170 : c.H > 400 ? 74 : 0, arc = P * rr, all = 2 * arc + 2 * side;
  // Distance along the loop from the middle of its foot, running up the right side
  const at = (d: number) => {
    d = ((d % all) + all) % all; const y1 = cy + side / 2, y2 = cy - side / 2;
    if (d <= arc / 2) { const a = P / 2 - d / rr; return [180 + rr * Math.cos(a), y1 + rr * Math.sin(a), a - P / 2] as const; }
    d -= arc / 2; if (d <= side) return [180 + rr, y1 - d, -P / 2] as const;
    d -= side; if (d <= arc) { const a = -d / rr; return [180 + rr * Math.cos(a), y2 + rr * Math.sin(a), a - P / 2] as const; }
    d -= arc; if (d <= side) return [180 - rr, y2 + d, P / 2] as const;
    d -= side; const a = P - d / rr; return [180 + rr * Math.cos(a), y1 + rr * Math.sin(a), a - P / 2] as const;
  };
  const span = L.length * lw + 6, gap = (all - span) / m.k, bw = Math.min(33, gap), cs = [c.t.bg, c.t.pop, "#fff", c.t.deep];
  let o = `<rect width="360" height="${c.H}" fill="${c.t.pale}"/><rect x="${180 - rr}" y="${n(cy - side / 2 - rr)}" width="${2 * rr}" height="${2 * rr + side}" rx="${rr}" fill="none" stroke="${c.t.deep}" stroke-width="2"/>`;
  for (let k = 0; k < m.k; k++) { const [x, y] = at(span / 2 + gap * (k + 0.5)), q = bw / 2 - 0.4, f = cs[k % 4]!; o += C(x, y, q, f, f === "#fff" ? `stroke="${c.t.deep}" stroke-opacity=".2"` : "") + C(x - q * 0.32, y - q * 0.36, q * 0.22, "#fff", 'opacity=".75"'); }
  L.forEach((ch, k) => { const [x, y, a] = at((k - (L.length - 1) / 2) * lw); if (!ch) { o += C(x, y, 11, c.t.pop) + C(x - 3.5, y - 4, 2.4, "#fff", 'opacity=".75"'); return; } o += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n((a * 180) / P)})">${R(-12, -13, 24, 26, 6, "#fff", `stroke="${c.t.deep}" stroke-opacity=".3"`)}${T(0, 6, ch, { s: 16.5, w: 700, f: c.t.deep, a: "middle" })}</g>`; });
  const w = words(e, 180, 178, { s: 29 * c.k, f: c.t.deep, a: "middle", lines: 4, small: 16 * c.k, maxH: 118 + side, lead: e.lead.replace(e.word, "").trim() }), y = cy - (w.h + 36) / 2;
  return o + w.at(y) + mark(180, y + w.h + 32, c.t.deep, "middle");
};

/** A stamp, postmarked today */
export const postage: Face = (e, c) => {
  const i = id(), w = tall(c) ? 282 : c.H > 400 ? 262 : 226, pic = w - 32, extra = tall(c) ? 92 : c.H > 400 ? 34 : 0, l = words(e, 0, w - 36, { s: 19 * c.k, f: INK, lines: 2, maxH: 62 * c.k }), h = 16 + pic + extra + 12 + l.h + 14, x = 180 - w / 2, y = tall(c) ? (c.top + c.bot - 24 - h) / 2 : (c.H - 30 - h) / 2, nx = Math.round(w / 18), ny = Math.round(h / 18);
  let holes = ""; for (let k = 0; k <= nx; k++) holes += C(x + (w * k) / nx, y, 5.4, "#000") + C(x + (w * k) / nx, y + h, 5.4, "#000"); for (let k = 0; k <= ny; k++) holes += C(x, y + (h * k) / ny, 5.4, "#000") + C(x + w, y + (h * k) / ny, 5.4, "#000");
  const at = words(e, x + 18, w - 36, { s: 19 * c.k, f: INK, lines: 2, maxH: 62 * c.k }), s = fit(e.v, c.photo ? pic - 40 : pic - 62, 92 * c.k, 700, -0.04), my = y + 16 + (pic + extra) / 2, pw = width(e.v, s, 700, -0.04) + 40, px = x + w - 8, py = y + 50;
  return `<rect width="360" height="${c.H}" fill="${c.t.pale}"/><defs><mask id="${i}"><rect width="360" height="${c.H}" fill="#fff"/>${holes}</mask></defs><g transform="rotate(-4 180 ${n(y + h / 2)})">${R(x + 3, y + 6, w, h, 2, c.t.deep, `opacity=".16" mask="url(#${i})"`)}<g mask="url(#${i})">${R(x, y, w, h, 0, "#fff")}</g>`
    + (c.photo ? cover(c.photo, x + 16, y + 16, pic, pic + extra, c.focus) + `<rect x="${n(x + 16)}" y="${n(y + 16)}" width="${pic}" height="${pic + extra}" fill="#000" opacity="${n(c.shade)}"/>` : pattern(c.t, x + 16, y + 16, pic, pic + extra) + R(180 - pw / 2, my - s * 0.36 - 20, pw, s * 0.72 + 40, 30, c.t.bg))
    + T(180 - s * 0.02, my + s * 0.36, e.v, { s, w: 700, f: c.photo ? "#fff" : c.t.on, a: "middle", ls: -0.04 }) + at.at(y + 16 + pic + extra + 12)
    + `<g opacity=".82" transform="rotate(14 ${n(px)} ${n(py)})"><g fill="none" stroke="${c.t.pupil}" stroke-width="2.4"><circle cx="${n(px)}" cy="${n(py)}" r="38"/>${[0, 1, 2, 3].map((k) => `<path d="M${n(px - 38 + Math.abs(k - 1.5) * 3)} ${n(py - 17 + k * 11)}q-9 -8 -18 0t-18 0t-18 0"/>`).join("")}</g>${C(px, py, 36.8, "#fff", 'opacity=".9"')}${T(px, py - 1, say(e.today, { day: "numeric", month: "short" }), { s: 14, w: 700, f: c.t.pupil, a: "middle" })}${T(px, py + 15, e.today.slice(0, 4), { s: 13, w: 700, f: c.t.pupil, a: "middle" })}</g></g>`
    + mark(180, tall(c) ? c.bot : c.H - 14, c.t.pupil, "middle");
};

/** Two of them, with the number over their heads */
export const together: Face = (e, c) => {
  const s = fit(e.v, 316, 128 * c.k, 600, -0.045), w = words(e, 180, 304, { s: 26 * c.k, f: c.t.on, a: "middle", lines: 2, maxH: 82 * c.k }), y = c.top + s * 0.72, gap = 14 + dip(e, s), end = y + gap + w.h, h = c.H - end - 24, q = Math.min(150, h * 0.94);
  // Two rounded bodies leaning in, heads touching, looking at each other
  const body = (x: number, wide: number, high: number, f: string, lean: number, eye: string, dx: number) => { const top = c.H - high; return `<g transform="rotate(${lean} ${x} ${c.H})">${R(x - wide / 2, top, wide, high + 60, wide / 2, f)}${lookers(x - dx * wide * 0.02, top + wide * 0.46, wide * 0.34, eye, dx, 0.1)}</g>`; };
  const w1 = Math.min(140, q), w2 = Math.min(120, q * 0.86), x1 = 112 + w1 / 2, x2 = x1 + w1 * 0.47 + w2 * 0.6;
  return ground(c) + T(180 - s * 0.025, y, e.v, { s, f: c.t.on, a: "middle", ls: -0.045 }) + w.at(y + gap) + body(x1, w1, h, c.t.pop, 5, c.t.pupil, 1) + body(x2, w2, h * 0.82, c.t.pale, -7, c.t.pupil, -1)
    + mark(24, c.bot, c.t.on);
};

/** A tape of it. The reels are eyes */
export const rewind: Face = (e, c) => {
  const z = tall(c) ? 1.04 : 1, w = 312, x = 24, h = 200 * z, s = fit(e.v, 230, 96 * c.k, 600, -0.045), foot = s * 0.72, gap = tall(c) ? 40 : c.H > 400 ? 34 : 22, all = h + gap + foot, y = c.top + (c.bot - (tall(c) ? 40 : 0) - c.top - all) / 2, l = block(e.title, 48, 264, { s: 21 * z, f: INK, lines: 2, maxH: 46 * z }), shell = c.themeName === "steps" ? "#FF7A2F" : c.t.pupil, ry = y + h * 0.6;
  const reel = (cx: number, dx: number) => oval(cx, ry, 44 * z, 62 * z, "#fff") + oval(cx + dx, ry + 7, 28 * z, 40 * z, c.t.pupil);
  const base = y + h + gap + foot, at = 24 + width(e.v, s, 600, -0.045) + 14, side = block(e.lead, at, 336 - at, { s: 26 * c.k, f: c.t.on, lines: 2, lh: 1 });
  return ground(c) + R(x, y, w, h, 24, shell) + R(x + 14, y + 14, w - 28, h * 0.76, 14, "#fff") + l.at(y + 24 + (46 * z - l.h) / 2) + `<path d="M${x + 14} ${n(y + h * 0.42)}H${x + w - 14}V${n(y + h * 0.78)}H${x + 14}Z" fill="${c.themeName === "steps" ? c.t.deep : c.t.pop}"/>` + reel(180 - 62, 3) + reel(180 + 62, -3) + R(180 - 24, ry - 15 * z, 48, 30 * z, 9, shell)
    + mark(180, y + h - 8 * z, "#fff", "middle") + T(24 - s * 0.03, base, e.v, { s, f: c.t.on, ls: -0.045 })
    + side.at(base - side.h + 3);
};

/** A rosette, pinned on whoever did it */
export const rosette: Face = (e, c) => {
  const w = words(e, 180, 304, { s: 25 * c.k, f: c.t.on, a: "middle", lines: 2, maxH: 78 * c.k }), top = c.bot - 28 - w.h, room = top - 8 - c.top, r = Math.min(150, (room - 6) / 2.5), cy = c.top + r + Math.max(0, (room - r * 2.5) / 2), N = 18, back = c.themeName === "steps" ? "#F5E6D3" : c.t.pale;
  let petals = ""; for (let k = 0; k < N; k++) { const a = (k / N) * 2 * P; petals += C(180 + r * 0.85 * Math.cos(a), cy + r * 0.85 * Math.sin(a), r * 0.165, c.t.pop); }
  const tail = (k: number) => `<path d="M${n(180 + k * r * 0.12)} ${n(cy + r * 0.5)}L${n(180 + k * r * 0.72)} ${n(cy + r * 0.62)}L${n(180 + k * r * 0.86)} ${n(cy + r * 1.36)}L${n(180 + k * r * 0.56)} ${n(cy + r * 1.2)}L${n(180 + k * r * 0.3)} ${n(cy + r * 1.42)}Z" fill="${back}"/>`;
  const s = fit(e.v, r * 1.18, r * 0.72, 700, -0.045), dark = c.themeName === "steps" ? "#1F1F24" : c.t.deep;
  return ground(c) + tail(-1) + tail(1) + petals + C(180, cy, r * 0.86, c.t.pop) + C(180, cy, r * 0.72, back) + eyes(180, cy - r * 0.36, r * 0.28, dark) + T(180 - s * 0.02, cy + r * 0.2 + s * 0.36, e.v, { s, w: 700, f: dark, a: "middle", ls: -0.045 }) + w.at(top) + mark(180, c.bot, c.t.on, "middle");
};

/** Peeking over the edge at the number, pretending not to */
export const sideEye: Face = (e, c) => {
  const s = Math.min(fit(e.v, 312, 176 * c.k, 600, -0.05), (c.bot - c.top) * 0.5), y = c.top + s * 0.72, w = words(e, 180, 292, { s: 24 * c.k, f: c.t.onPop, a: "middle", lines: 3, maxH: 88 * c.k }), foot = c.bot - 28 - w.h, eye = Math.min(tall(c) ? 140 : 112, Math.max(56, (foot - y - 14) * 0.8)), ey = foot - 10 - eye / 2, head = Math.min(ey - eye * 0.12, (y + ey) / 2 + eye * 0.2);
  return ground(c) + T(180 - s * 0.025, y, e.v, { s, f: c.t.on, a: "middle", ls: -0.05 }) + `<path d="M0 ${c.H}V${n(head + 74)}Q0 ${n(head)} 90 ${n(head)}H270Q360 ${n(head)} 360 ${n(head + 74)}V${c.H}Z" fill="${c.t.pop}"/>` + lookers(180, ey, eye, c.t.pupil, 0.7, -1) + w.at(foot) + mark(180, c.bot, c.t.onPop, "middle");
};
