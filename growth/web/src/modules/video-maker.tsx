// The Video tab of a piece: watch it, change how it looks, save the file.
import { Download, Pause, Play, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CAST, LOOKS, type Rec } from "../../../shared/schema.ts";
import { fontsReady, save as download, THEMES } from "../cards/index.ts";
import { say } from "../api.ts";
import { short } from "../dates.ts";
import { Button, Field, Segmented, Select, TextField, toast } from "../ui.tsx";
import { film, frame, numberOf, type Film } from "../video/film.ts";
import { RATE, soundtrack } from "../video/sound.ts";
import { DateField } from "./content-sheet.tsx";
import "./videos.css";

type Piece = Rec<"content">;
export const videoName = (c: Piece) => `${c.scheduled_for ? c.scheduled_for + "-" : ""}${c.title.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 48) || "video"}.mp4`;
const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

/** Text is measured to be laid out, so nothing is drawn before the font is here */
export function useFonts() { const [on, set] = useState(false); useEffect(() => { fontsReady().then(() => set(true), () => set(true)); }, []); return on; }
export function Still({ c, at = 0 }: { c: Piece; at?: number }) {
  const on = useFonts(), svg = useMemo(() => (on ? frame(film(c), at) : ""), [on, c, at]);
  return <div className="v-screen" role="img" aria-label={`Cover of ${c.title}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
/** Making a file takes a while, so it can be watched and stopped */
export function useMaking() {
  const [k, set] = useState<number | null>(null), stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const make = async (f: Film): Promise<Blob> => { const a = (stop.current = new AbortController()); set(0); try { const { mp4 } = await import("../video/save.ts"); return await mp4(f, set, a.signal); } finally { set(null); } };
  return { k, make, stop: () => stop.current?.abort() };
}
export const stopped = (e: unknown) => (e as Error)?.name === "AbortError";
export const Bar = ({ k, label, stop }: { k: number; label: string; stop: () => void }) => <div className="v-bar"><progress max={1} value={k} aria-label={label} /><span className="small soft num">{label}, {Math.round(k * 100)}%</span><Button sm kind="plain" onClick={stop}><X aria-hidden />Stop</Button></div>;

function Player({ f, name }: { f: Film; name: string }) {
  const on = useFonts(), [t, set] = useState(0), [playing, setPlaying] = useState(false), audio = useRef<{ ctx: AudioContext; from: number } | null>(null);
  const quit = () => { void audio.current?.ctx.close().catch(() => {}); audio.current = null; };
  useEffect(() => { setPlaying(false); quit(); set((x) => Math.min(x, f.total - 0.01)); }, [f]);
  useEffect(() => quit, []);
  useEffect(() => {
    if (!playing) return;
    const from = t >= f.total - 0.05 ? 0 : t, began = performance.now();
    if (f.sound) { const ctx = new AudioContext(), s = soundtrack(f), b = ctx.createBuffer(1, s.length, RATE), n = ctx.createBufferSource(); b.copyToChannel(s as Float32Array<ArrayBuffer>, 0); n.buffer = b; n.connect(ctx.destination); n.start(0, from); audio.current = { ctx, from }; }
    let id = requestAnimationFrame(function step() { const now = from + (performance.now() - began) / 1000; if (now >= f.total) { set(f.total - 0.01); setPlaying(false); return; } set(now); id = requestAnimationFrame(step); });
    return () => { cancelAnimationFrame(id); quit(); };
  }, [playing]);
  return <div className="v-player"><button className="v-screen" aria-label={playing ? "Pause" : `Play ${name}`} onClick={() => setPlaying(!playing)}><span dangerouslySetInnerHTML={{ __html: on ? frame(f, t) : "" }} />{!playing && <i><Play aria-hidden /></i>}</button>
    <div className="row"><Button icon sm kind="plain" aria-label={playing ? "Pause the video" : "Play the video"} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</Button><input type="range" min={0} max={f.total - 0.01} step={0.01} value={t} aria-label="Where you are in the video" aria-valuetext={`${Math.floor(t)} seconds`} onChange={(e) => { setPlaying(false); set(+e.target.value); }} /><span className="small soft num">{clock(t)} of {clock(Math.round(f.total))}</span></div></div>;
}

export function Maker({ c, save, blanks }: { c: Piece; save: (p: Partial<Piece>) => unknown; blanks: number }) {
  const v = c.video!, put = (p: Partial<typeof v>) => void save({ video: { ...v, ...p } }), f = useMemo(() => film(c), [c.beats, c.video, c.scheduled_for, c.published_on]), making = useMaking(), shows = c.beats.some((b) => b.say.includes("{n}"));
  const go = async () => { try { download(await making.make(f), videoName(c)); toast("Saved to your downloads"); } catch (e) { if (!stopped(e)) say(e); } };
  return <div className="v-make"><Player f={f} name={c.title} />
    <div className="stack loose">
      {blanks > 0 && <p className="notice warn">Fill in the blanks first. They’d be in the video.</p>}
      {making.k !== null ? <Bar k={making.k} label="Making the video" stop={making.stop} /> : <div className="row wrap"><Button kind="main" disabled={blanks > 0} onClick={go}><Download aria-hidden />Save the video</Button><span className="small soft">MP4, 1080 by 1920. Keep this tab open while it’s made.</span></div>}
      <section className="stack"><h3>How it looks</h3>
        <Select label="Character" value={v.cast} options={Object.entries(CAST) as [typeof v.cast, string][]} onChange={(cast) => put({ cast })} />
        <div className="field"><span id="v-colour">Colour</span><div className="v-looks" role="group" aria-labelledby="v-colour">{LOOKS.map((x) => <button key={x} aria-label={THEMES[x].name} aria-pressed={v.theme === x} style={{ background: `linear-gradient(135deg, ${THEMES[x].bg} 50%, ${THEMES[x].pop} 50%)` }} onClick={() => put({ theme: x })} />)}</div></div>
        <Segmented label="Sound" value={v.sound ? "on" : "off"} options={[["on", "With sound"], ["off", "Silent"]]} onChange={(x) => put({ sound: x === "on" })} />
      </section>
      <section className="stack"><h3>The number</h3>
        <Segmented label="Where the number comes from" value={v.from ? "real" : "story"} options={[["real", "A real date"], ["story", "Made up"]]} onChange={(x) => put({ from: x === "real" ? "2020-01-01" : null })} />
        {v.from ? <DateField label="Count from" value={v.from} onSave={(from) => from && put({ from })} hint={`${numberOf(c).toLocaleString("en")} days ${c.scheduled_for ? `on ${short(c.scheduled_for)}, the day it goes out` : "today. Pick a day to post, so the number is right that day"}. If you move the day, save the video again.`} />
          : <TextField label="Days" type="number" value={String(v.number)} onSave={(x) => { const number = Math.round(Number(x)); if (x.trim() && number >= 0 && number <= 99999) return save({ video: { ...v, number } }); }} hint="For a cartoon’s story. Say in the caption that it’s made up." />}
        {!shows && <p className="small soft">No shot shows the number yet. Write {"{n}"} in a shot’s words, like “{"{n}"} days since anyone washed us”.</p>}
      </section>
      <p className="small soft">The words, order and timing come from the shots in Write. <button className="c-link" onClick={() => void save({ video: null })}>I’d rather film this one</button></p>
    </div></div>;
}
