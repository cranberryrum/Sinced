// The soundtrack, worked out from the shots: a soft tune, a pop per shot, ticks while
// the number climbs, a bell when it lands. All made here, so nobody owns it but us.
import type { Film } from "./film.ts";

export const RATE = 48000;
const TAU = Math.PI * 2, hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function soundtrack(f: Film): Float32Array {
  const out = new Float32Array(Math.ceil(f.total * RATE));
  const add = (at: number, len: number, gain: number, wave: (s: number) => number) => {
    const from = Math.floor(at * RATE), many = Math.floor(len * RATE);
    for (let i = 0; i < many && from + i < out.length; i++) if (from + i >= 0) out[from + i]! += wave(i / RATE) * gain * Math.min(1, i / 96) * Math.min(1, (many - i) / 480);
  };
  const pluck = (at: number, note: number, gain: number, ring = 0.5) => { const w = hz(note) * TAU; add(at, ring * 2, gain, (s) => (Math.sin(w * s) + 0.35 * Math.sin(w * 3.93 * s) * Math.exp(-s * 22)) * Math.exp(-s / ring * 3.2)); };
  const pop = (at: number, gain = 0.2) => { let p = 0; add(at, 0.11, gain, (s) => { p += (TAU * (340 + 520 * Math.exp(-s * 40))) / RATE; return Math.sin(p) * Math.exp(-s * 34); }); };
  const tock = (at: number, high: boolean) => add(at, 0.07, 0.24, (s) => Math.sin(TAU * (high ? 1150 : 860) * s) * Math.exp(-s * 70));

  // Two bars, plucked quietly. Each character has its own key
  const root = 57 + ([...f.cast].reduce((a, c) => a + c.charCodeAt(0), 0) % 6), tune = [0, 7, 12, 7, 4, 7, 16, 7, 5, 9, 12, 9, 7, 11, 14, 11], beat = 60 / 104 / 2;
  const quiet = (at: number) => f.scenes.some((s) => s.act === "wait" && at >= s.start && at < s.start + s.len);
  for (let i = 0; i * beat < f.total - 1; i++) if (!quiet(i * beat)) { pluck(i * beat, root + tune[i % 16]!, 0.075); if (i % 4 === 0) pluck(i * beat, root - 12 + [0, 0, 5, 7][Math.floor((i % 16) / 4)]!, 0.13, 0.8); }

  for (const s of f.scenes) {
    if (s.act === "wait") for (let i = 0; i < 3; i++) tock(s.start + (i * s.len) / 3, i % 2 === 0);
    else if (s.act === "count") {
      const land = s.start === 0 ? 0.12 : s.start + 1.05;
      if (s.start) for (let i = 0; i < 14; i++) tock(s.start + 1.05 * (i / 14) ** 1.5, i % 2 === 0);
      [0, 7, 12].forEach((x, i) => pluck(land + i * 0.05, root + 12 + x, 0.2, 1.1));
    } else if (s.act === "app") [0, 4, 7, 12].forEach((x, i) => pluck(s.start + 0.1 + i * 0.1, root + 12 + x, 0.15, 0.9));
    else pop(s.start);
    if (s.act === "hop") for (let i = 1; i <= 3 && i * 0.62 < s.len; i++) pop(s.start + i * 0.62, 0.13);
  }
  // Even loudness, no clipping, and a gentle end
  let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x));
  const g = 0.7 / (peak || 1), tail = RATE * 0.5;
  for (let i = 0; i < out.length; i++) out[i]! *= g * Math.min(1, (out.length - i) / tail);
  return out;
}
