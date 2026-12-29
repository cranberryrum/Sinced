// Turns a card into a PNG that looks the same everywhere: the font, icon,
// pattern and photo all go inside the SVG before it's drawn.
import { files, FORMATS, W } from "./kit.ts";
import { svg, type Params, type Template } from "./templates.ts";

const WEIGHTS = { 500: "Medium", 600: "SemiBold", 700: "Bold", 900: "Black" } as const;
const kept = new Map<string, Promise<string>>();
/** A file as a data: address, fetched once */
function inline(url: string): Promise<string> {
  let p = kept.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => { if (!r.ok) throw new Error("Part of this picture couldn’t be loaded."); const b = await r.blob(); return new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = no; f.readAsDataURL(b); }); });
    p.catch(() => kept.delete(url)); kept.set(url, p);
  }
  return p;
}
/** Text is measured before it's drawn, so wait for this first */
export async function fontsReady() {
  await Promise.all(Object.entries(WEIGHTS).map(async ([w, name]) => {
    if (![...document.fonts].some((f) => f.family.replace(/["']/g, "") === "Allo" && f.weight === w)) document.fonts.add(new FontFace("Allo", `url(${files.base}fonts/Allo-${name}.otf)`, { weight: w }));
    await document.fonts.load(`${w} 20px Allo`);
  }));
}
/** The whole card in one file, needing nothing from anywhere */
export async function standalone(t: Template, p: Params, slide: number, scale: number): Promise<string> {
  await fontsReady();
  let s = svg(t, p, slide);
  s = svg(t, p, slide, { style: await fontCss(s), size: 3 * scale });
  return embed(s);
}
/** The fonts this drawing uses, as CSS that needs nothing from anywhere */
export async function fontCss(s: string): Promise<string> {
  const used = Object.keys(WEIGHTS).filter((w) => s.includes(`font-weight="${w}"`)) as unknown as (keyof typeof WEIGHTS)[];
  return (await Promise.all(used.map(async (w) => `@font-face{font-family:Allo;font-weight:${w};src:url(${await inline(`${files.base}fonts/Allo-${WEIGHTS[w]}.otf`)})}`))).join("");
}
/** Puts every linked picture inside the drawing */
export async function embed(s: string): Promise<string> {
  for (const [all, href] of new Set([...s.matchAll(/<image href="([^"]+)"/g)].map((m) => [m[0], m[1]!] as const))) if (!href.startsWith("data:")) s = s.replaceAll(all, `<image href="${await inline(href)}"`);
  return s;
}
/** scale 1 is 1080 wide, 2 is 2160 */
export async function png(t: Template, p: Params, slide = 0, scale = 1): Promise<Blob> {
  const s = await standalone(t, p, slide, scale), url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
  try {
    const img = new Image(), cv = document.createElement("canvas"), w = W * 3 * scale, h = FORMATS[p.format].h * 3 * scale;
    img.src = url; await img.decode();
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d")!;
    // Safari can draw a first frame before the font inside has loaded, so draw, wait, draw again
    g.drawImage(img, 0, 0, w, h); await new Promise((ok) => setTimeout(ok, /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ? 250 : 0));
    g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    return await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("Your browser couldn’t make the picture."))), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}
const slug = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 48) || "card";
export const fileName = (name: string, p: Params, slide?: string, scale = 1) => `${slug(name)}${slide ? "-" + slug(slide) : ""}-${p.format.replace(":", "x")}${scale > 1 ? `@${scale}x` : ""}.png`;
export function save(b: Blob, name: string) { const a = document.createElement("a"), url = URL.createObjectURL(b); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000); }

/** Several pictures in one .zip, stored as they are (PNGs don't shrink) */
export async function zip(items: { name: string; blob: Blob }[]): Promise<Blob> {
  const table = Array.from({ length: 256 }, (_, k) => { for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; return k >>> 0; });
  const parts: BlobPart[] = [], index: BlobPart[] = []; let at = 0, size = 0;
  for (const { name, blob } of items) {
    const data = new Uint8Array(await blob.arrayBuffer()), label = new TextEncoder().encode(name); let crc = 0xffffffff;
    for (const b of data) crc = table[(crc ^ b) & 255]! ^ (crc >>> 8);
    const head = (central: boolean) => { const v = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const u16 = (x: number) => { v.setUint16(o, x, true); o += 2; }, u32 = (x: number) => { v.setUint32(o, x >>> 0, true); o += 4; }; u32(central ? 0x02014b50 : 0x04034b50); if (central) u16(20); u16(20); u16(0x0800); u16(0); u16(0); u16(0x5c21); u32(~crc); u32(data.length); u32(data.length); u16(label.length); u16(0); if (central) { u16(0); u16(0); u16(0); u32(0); u32(at); } return v.buffer as ArrayBuffer; };
    const c = head(true); parts.push(head(false), label, data); index.push(c, label); size += 46 + label.length; at += 30 + label.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, items.length, true); end.setUint16(10, items.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end.buffer as ArrayBuffer], { type: "application/zip" });
}

/** The least shade that keeps white words readable (4.5 to 1) over the photo's bright parts */
export async function shadeNeeded(href: string, shade: string): Promise<number> {
  const img = new Image(); img.src = await inline(href); await img.decode();
  const cv = document.createElement("canvas"); cv.width = cv.height = 48; const g = cv.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data, lum = (r: number, gg: number, b: number) => { const f = (x: number) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
  const px = Array.from({ length: 48 * 48 }, (_, i) => [d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!] as const).sort((a, b) => lum(...a) - lum(...b)), [r, gg, b] = px[Math.floor(px.length * 0.92)]!, s = [1, 3, 5].map((i) => parseInt(shade.slice(i, i + 2), 16));
  for (let a = 0; a < 0.9; a += 0.02) if (1.05 / (lum(r * (1 - a) + s[0]! * a, gg * (1 - a) + s[1]! * a, b * (1 - a) + s[2]! * a) + 0.05) >= 4.5) return a;
  return 0.9;
}
