// Draws every frame and packs them with the sound into one MP4, inside the browser.
// Only loaded when someone saves a video, because the encoder is large.
import { AudioBufferSource, BufferTarget, CanvasSource, canEncodeAudio, canEncodeVideo, Mp4OutputFormat, Output } from "mediabunny";
import { registerAacEncoder } from "@mediabunny/aac-encoder";
import { embed, fontCss, fontsReady } from "../cards/export.ts";
import { FPS, frame, H, type Film } from "./film.ts";
import { RATE, soundtrack } from "./sound.ts";

export const SIZE = { w: 1080, h: 1920 };
export async function picture(f: Film, time: number, css: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([await embed(frame(f, time, { style: css, size: 3 }))], { type: "image/svg+xml" })), img = new Image();
  try { img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
}
/** progress runs from 0 to 1. Stop it with the signal */
export async function mp4(f: Film, progress: (k: number) => void, signal?: AbortSignal): Promise<Blob> {
  await fontsReady();
  if (!("VideoEncoder" in window) || !(await canEncodeVideo("avc", { width: SIZE.w, height: SIZE.h, bitrate: 6e6 }))) throw new Error("This browser can’t make an MP4. Open the workspace in Chrome or a recent Safari.");
  if (f.sound && !(await canEncodeAudio("aac"))) registerAacEncoder();
  const css = await fontCss(f.scenes.map((s) => frame(f, s.start + s.len / 2)).join("")), cv = document.createElement("canvas"); cv.width = SIZE.w; cv.height = SIZE.h;
  const g = cv.getContext("2d", { alpha: false })!, target = new BufferTarget(), file = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(cv, { codec: "avc", bitrate: 6e6, keyFrameInterval: 1 }), audio = f.sound ? new AudioBufferSource({ codec: "aac", bitrate: 128e3 }) : null;
  file.addVideoTrack(video, { frameRate: FPS }); if (audio) file.addAudioTrack(audio);
  try {
    await file.start();
    if (audio) { const s = soundtrack(f), b = new AudioBuffer({ length: s.length, numberOfChannels: 2, sampleRate: RATE }); b.copyToChannel(s as Float32Array<ArrayBuffer>, 0); b.copyToChannel(s as Float32Array<ArrayBuffer>, 1); await audio.add(b); audio.close(); }
    // Safari can miss the font in the first picture it draws
    await picture(f, 0, css); await new Promise((ok) => setTimeout(ok, 200));
    const many = Math.round(f.total * FPS), ahead = 6, line: Promise<HTMLImageElement>[] = [];
    for (let i = 0; i < many; i++) {
      signal?.throwIfAborted();
      while (line.length < ahead && i + line.length < many) { const p = picture(f, (i + line.length) / FPS, css); p.catch(() => {}); line.push(p); }
      g.drawImage(await line.shift()!, 0, 0, SIZE.w, SIZE.h);
      await video.add(i / FPS, 1 / FPS); progress((i + 1) / many);
    }
    await file.finalize();
  } catch (e) { await file.cancel().catch(() => {}); throw e; }
  return new Blob([target.buffer!], { type: "video/mp4" });
}
