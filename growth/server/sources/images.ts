// Real generated pictures, through whichever image service has a key.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.ts";
import { getJSON, SourceError } from "./http.ts";

export const imageStatus = () => {
  const ok = (config.imageProvider === "openai" && !!config.openaiKey) || (config.imageProvider === "gemini" && !!config.geminiKey);
  return { ready: ok, provider: ok ? config.imageProvider : null, how: ok ? `Using ${config.imageProvider}` : "Add OPENAI_API_KEY or GEMINI_API_KEY to growth/.env. Until then, upload pictures made elsewhere." };
};
export function saveFile(bytes: Buffer): { file: string; width: number; height: number } {
  const t = sniff(bytes);
  if (!t) throw new SourceError("That isn’t a PNG, JPEG or WebP picture.");
  const file = `${randomUUID()}.${t.ext}`;
  writeFileSync(resolve(config.dataDir, "files", file), bytes);
  return { file, width: t.w, height: t.h };
}
/** Type and size from the bytes themselves; the file name is never trusted */
export function sniff(b: Buffer): { ext: string; w: number; h: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { ext: "png", w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const f = b.toString("latin1", 12, 16);
    if (f === "VP8X") return { ext: "webp", w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (f === "VP8 ") return { ext: "webp", w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (f === "VP8L") { const n = b.readUInt32LE(21); return { ext: "webp", w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
  }
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < b.length; ) { if (b[i] !== 0xff) return null; const m = b[i + 1]!; if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ext: "jpg", w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
  }
  return null;
}
export async function generateImage(prompt: string, ratio: "1:1" | "4:5" | "9:16" | "16:9") {
  if (!imageStatus().ready) throw new SourceError(imageStatus().how);
  let b64: string | undefined;
  if (config.imageProvider === "openai") {
    const size = { "1:1": "1024x1024", "4:5": "1024x1280", "9:16": "1008x1792", "16:9": "1792x1008" }[ratio];
    const r = await getJSON("https://api.openai.com/v1/images/generations", { method: "POST", signal: AbortSignal.timeout(180_000), headers: { authorization: `Bearer ${config.openaiKey}`, "content-type": "application/json" }, body: JSON.stringify({ model: config.imageModel || "gpt-image-2.6-sunburst", prompt, size, n: 1 }) }, "OpenAI");
    b64 = r?.data?.[0]?.b64_json;
  } else {
    const r = await getJSON(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.imageModel || "gemini-nano-banana-3")}:generateContent`, { method: "POST", signal: AbortSignal.timeout(180_000), headers: { "x-goog-api-key": config.geminiKey, "content-type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: ratio } } }) }, "Gemini");
    b64 = r?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData?.data;
  }
  if (!b64) throw new SourceError("The image service sent no picture. It may have declined the prompt.");
  return { ...saveFile(Buffer.from(b64, "base64")), provider: config.imageProvider };
}
