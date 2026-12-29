// The cartoon characters. Each stands on y = 0, centred on x = 0, up to about 230 tall.
// k runs from 0 to 1 over the video, so things can get worse as the story goes on.
import type { Cast } from "../../../shared/schema.ts";
import { C, n, oval, R, type Theme } from "../cards/kit.ts";

export type Eye = { dx: number; dy: number; /** 0 open, 1 shut */ lid: number; /** 1 is normal */ big: number };
export type Pose = { t: Theme; k: number; eye: Eye; time: number };
type Draw = (p: Pose) => string;

const INK = "#1D1C1E", CREAM = "#FFF6E9", CARD = "#D9A066", CARD2 = "#B97F48", CARD3 = "#EDBE8A";
const P = (d: string, f: string, m = "") => `<path d="${d}" fill="${f}" ${m}/>`;
const L = (d: string, stroke: string, w: number, m = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${m}/>`;
const turn = (deg: number, x: number, y: number, s: string) => `<g transform="rotate(${n(deg)} ${n(x)} ${n(y)})">${s}</g>`;

/** The pair of eyes. white: on dark things. Otherwise solid ovals, like the app's icon */
function pair(x: number, y: number, h: number, e: Eye, white = false, ink = INK, shut = white ? "#fff" : ink) {
  const H = h * e.big, w = H * 0.66, gap = H * 0.42;
  return [-1, 1].map((s) => {
    const cx = x + s * gap;
    if (e.lid > 0.8) return L(`M${n(cx - w * 0.42)} ${n(y + H * 0.06)}q${n(w * 0.42)} ${n(H * 0.2)} ${n(w * 0.84)} 0`, shut, H * 0.12);
    const open = H * (1 - e.lid);
    return white ? oval(cx, y, w, open, "#fff") + (e.lid < 0.5 ? oval(cx + e.dx * w * 0.18, y + e.dy * H * 0.16, w * 0.6, open * 0.6, ink) : "")
      : oval(cx + e.dx * H * 0.13, y + e.dy * H * 0.1, w, open, ink) + (e.lid < 0.5 ? oval(cx + e.dx * H * 0.2 + w * 0.14, y + e.dy * H * 0.14 - H * 0.22, w * 0.26, H * 0.2, "#fff") : "");
  }).join("");
}
const some = (count: number, k: number, f: (i: number) => string) => Array.from({ length: Math.round(count * k) }, (_, i) => f(i)).join("");

export const DRAW: Record<Cast, Draw> = {
  eyes: ({ t, eye }) => R(-88, -176, 176, 176, 88, t.pop) + R(-88, -90, 176, 90, 26, t.pop) + pair(0, -104, 74, eye, false, t.pupil),

  sheets: ({ t, k, eye }) => {
    const wave = `M-104 -118 q26 -22 52 -4 t52 -2 t52 4 t52 0 L112 -34 q-14 22 -34 8 q-16 18 -40 4 q-20 18 -42 2 q-22 16 -42 0 q-24 14 -40 -4 q-24 10 -30 -14z`;
    return R(-122, -192, 22, 192, 11, "#8A4B2A") + R(100, -150, 22, 150, 11, "#8A4B2A") + R(-112, -52, 224, 36, 10, "#8A4B2A")
      + R(-92, -164, 92, 56, 26, "#fff") + R(-6, -162, 90, 54, 26, "#F3E8DC") + P(wave, CREAM)
      + L("M-84 -46 q10 -26 2 -46 M88 -48 q-12 -20 -2 -44", "#E2CFBB", 5)
      + some(13, k, (i) => C(-86 + ((i * 53) % 172), -38 - ((i * 31) % 26), 2.6 + (i % 3), i % 2 ? "#B97F48" : "#8A4B2A"))
      + (k > 0.55 ? turn(-16, 70, -116, R(52, -124, 38, 15, 7, t.pop)) : "") + pair(0, -80, 46, eye);
  },

  toothbrush: ({ t, k, eye }) => {
    const bristles = Array.from({ length: 9 }, (_, i) => { const x = -36 + i * 9, lean = (i - 4) * 7 * k + (i % 2 ? 9 : -9) * k; return turn(lean, x, -188, R(x - 4, -226 + (i % 3) * 5 * k, 8, 42, 4, i % 3 === 1 ? t.pop : "#fff")); }).join("");
    return bristles + R(-46, -192, 92, 104, 40, "#FFD45E") + R(-15, -96, 30, 96, 14, "#FFD45E") + R(-15, -52, 30, 10, 0, "#F1A92A") + R(-15, -34, 30, 10, 0, "#F1A92A") + pair(0, -140, 48, eye);
  },

  phone: ({ t, eye }) => R(-66, -222, 132, 222, 28, "#D8D9DE") + R(-59, -215, 118, 208, 22, INK) + R(-49, -184, 98, 132, 8, t.bg) + R(-14, -201, 28, 5, 2.5, "#55565C") + C(0, -30, 14, "#2C2C31", 'stroke="#55565C" stroke-width="2"') + pair(0, -120, 58, eye, true),

  earth: ({ eye, time }) => {
    const a = time * 1.5, x = Math.cos(a) * 128, y = -112 + Math.sin(a) * 30, front = Math.sin(a) > 0;
    const craft = turn(-18, x, y, R(x - 24, y - 6, 16, 12, 2, "#FFD45E") + R(x + 8, y - 6, 16, 12, 2, "#FFD45E") + R(x - 9, y - 9, 18, 18, 6, "#fff"));
    return (front ? "" : craft) + C(0, -104, 100, "#4AA3F0") + `<clipPath id="earthc">${C(0, -104, 100, "#000")}</clipPath><g clip-path="url(#earthc)">${P("M-110 -170q34 -34 74 -24q26 8 10 30q-18 12 -10 26q-30 18 -44 2q-20 -6 -30 -34z", "#7CC06A")}${P("M30 -210q46 0 78 44q6 40 -22 34q-20 -20 -40 -16q-26 -8 -16 -62z", "#7CC06A")}${P("M-52 -44q30 -12 56 4q20 26 -10 48q-40 6 -46 -52z", "#7CC06A")}${P("M66 -74q24 -4 36 14q-8 30 -34 26q-14 -18 -2 -40z", "#7CC06A")}${P("M-60 -14q60 -18 120 0v30h-120z", "#fff")}</g>`
      + pair(0, -112, 62, eye) + (front ? craft : "");
  },

  desk: ({ t, k, eye }) => R(-104, -124, 208, 124, 8, CARD) + P("M-104 -124h208l-14 -18h-180z", CARD3) + R(-18, -142, 36, 52, 0, "#F2D9B8") + R(-104, -20, 208, 20, 6, CARD2) + turn(-3, -60, -30, R(-90, -42, 56, 5, 2.5, CARD2) + R(-90, -33, 38, 5, 2.5, CARD2))
    + R(-34, -192, 78, 48, 6, INK) + R(-28, -187, 66, 38, 3, t.pop) + R(-46, -146, 102, 7, 3, "#C9CBD1")
    + (k > 0.35 ? R(-84, -164, 24, 22, 5, "#fff") + L("M-60 -158 q12 2 0 11", "#fff", 4) : "")
    + (k > 0.7 ? L("M78 -144 V-190 L62 -206", INK, 5) + P("M40 -204 l24 -20 l18 22 z", "#F03234") : "") + pair(0, -66, 50, eye),

  envelope: ({ t, k, eye }) => { const tie = k < 0.75; return R(-112, -156, 224, 156, 16, "#fff") + L("M-104 -146 L0 -84 L104 -146", "#D9D5DF", 7) + pair(0, -80, 50, eye) + (tie ? P("M-9 -46h18l-4 11l9 20l-14 11l-14 -11l9 -20z", t.name === "Puffs" ? "#6E45D8" : t.bg, 'stroke="#fff" stroke-width="2"') : ""); },

  tab: ({ t, k, eye }) => {
    const more = Math.round(7 * k), w = 112 - k * 30;
    return Array.from({ length: more }, (_, i) => { const s = i % 2 ? 1 : -1, x = s * (30 + (i + 1) * 11); return R(x - 26, -182, 52, 40, 12, i % 3 ? "#C9CBD1" : "#A9ACB5"); }).join("")
      + R(-112, -150, 224, 150, 18, "#fff") + R(-w / 2, -186, w, 56, 16, "#fff") + R(-96, -128, 192, 22, 11, "#ECEDF0") + C(-84, -117, 5, t.bg) + R(-72, -120, 80, 6, 3, "#C9CBD1") + pair(0, -62, 54, eye);
  },

  laptop: ({ t, k, eye, time }) => R(-98, -168, 196, 140, 14, "#C9CBD1") + R(-89, -159, 178, 122, 8, INK) + R(-124, -30, 248, 22, 11, "#E3E4E8") + R(-26, -30, 52, 8, 4, "#B7BAC2") + pair(0, -110, 48, eye, true)
    + R(-58, -62, 116, 9, 4.5, "#45454D") + R(-58, -62, 14 + 14 * (0.5 + 0.5 * Math.sin(time * 2)), 9, 4.5, t.pop) + (k > 0.6 ? L("M-60 -184 q-9 -10 0 -20 t0 -20 M0 -184 q-9 -10 0 -20 t0 -20 M60 -184 q-9 -10 0 -20 t0 -20", "#fff", 5, `opacity="${n(0.4 + 0.25 * Math.sin(time * 4))}"`) : ""),

  coffee: ({ eye, time, k }) => R(-92, -20, 184, 20, 8, INK) + R(-92, -222, 38, 214, 10, INK) + R(-92, -222, 176, 42, 12, INK) + P("M-38 -160h96l22 116q0 22 -22 22h-96q-22 0 -22 -22z", "#EAF4F6") + P(`M-52 ${n(-100 + k * 30)}h124l8 ${n(56 - k * 30)}q0 22 -22 22h-96q-22 0 -22 -22z`, "#7A4426") + L("M76 -140 q44 0 36 44 q-6 30 -30 34", INK, 13) + R(-46, -172, 112, 16, 8, INK) + C(66, -201, 6, Math.sin(time * 5) > 0 ? "#F03234" : "#7A2020") + pair(10, -84, 54, eye, true, INK, INK),

  pluto: ({ eye }) => C(0, -92, 90, "#E3C7A6") + `<clipPath id="plutoc">${C(0, -92, 90, "#000")}</clipPath><g clip-path="url(#plutoc)">${P("M-6 -12c-60 -34 -72 -74 -40 -88c22 -8 38 8 42 20c6 -14 28 -26 48 -12c26 22 -4 58 -50 80z", "#FFF3E2")}${P("M-100 -120q40 20 60 -10t60 -20t90 10v-60h-210z", "#C99E76")}</g>` + C(-52, -140, 9, "#B78A62") + C(44, -150, 13, "#B78A62") + pair(0, -112, 50, eye),

  pin: ({ eye }) => oval(0, -4, 70, 14, "#00000030") + P("M0 -4C-26 -52 -82 -92 -82 -142a82 82 0 0 1 164 0c0 50 -56 90 -82 138z", "#F03234") + C(0, -142, 56, "#fff") + pair(0, -142, 58, eye),

  dog: ({ t, k, eye, time }) => {
    const wag = Math.sin(time * 14) * 16;
    return turn(wag, 66, -40, L("M66 -40 q34 -10 36 -48", "#B97F48", 17)) + R(-66, -104, 134, 104, 46, "#D9A066") + R(-52, -34, 34, 34, 15, "#EDBE8A") + R(20, -34, 34, 34, 15, "#EDBE8A")
      + R(-72, -214, 144, 124, 56, "#D9A066") + P("M-62 -196c-34 -8 -48 40 -40 74c6 22 32 18 36 -6z", "#8A4B2A") + P("M62 -196c34 -8 48 40 40 74c-6 22 -32 18 -36 -6z", "#8A4B2A") + oval(0, -122, 70, 48, "#FFF6E9") + oval(0, -136, 26, 17, INK) + L("M0 -128v9q-8 9 -16 3M0 -119q8 9 16 3", INK, 3.5)
      + R(-44, -98, 88, 13, 6.5, t.name === "Mosaic" ? "#4D4AFD" : "#F03234") + C(0, -84, 9, "#FFD45E") + (k > 0.5 ? turn(-8, -96, -10, R(-134, -26, 62, 26, 13, "#4D4AFD") + R(-100, -20, 28, 12, 6, "#FFF6E9")) : "") + pair(0, -170, 44, eye);
  },

  key: ({ eye, time }) => turn(Math.sin(time * 2.2) * 4, 0, -210, L("M-30 -210a30 30 0 1 0 60 0a30 30 0 1 0 -60 0", "#C9CBD1", 8) + C(0, -136, 60, "#FFC66B") + C(0, -182, 9, INK) + R(-15, -84, 30, 84, 8, "#FFC66B") + R(8, -50, 32, 15, 5, "#FFC66B") + R(8, -24, 24, 15, 5, "#FFC66B") + pair(0, -132, 52, eye)),

  umbrella: ({ t, eye, k }) => {
    const c = t.pop === "#A9B8FF" ? "#FFD45E" : "#F03234", drips = k > 0.3 ? "" : [-70, 10, 78].map((x, i) => oval(x, -62 + (i % 2) * 14, 8, 14, "#A9D8FF")).join("");
    return L("M0 -120V-22q0 18 -18 18t-18 -16", "#8A4B2A", 11) + P("M-116 -104a116 112 0 0 1 232 0q-19 -20 -38.600 0q-19 -20 -38.600 0q-19 -20 -38.700 0q-19 -20 -38.700 0q-19 -20 -38.700 0q-19 -20 -38.700 0z", c) + R(-5, -230, 10, 20, 5, "#8A4B2A") + drips + pair(0, -158, 52, eye, c === "#F03234");
  },
};
