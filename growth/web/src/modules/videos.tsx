// Every video the workspace makes, in posting order, so a month can be checked and saved in one sitting.
import { Check as Tick, Download } from "lucide-react";
import { useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { say, useList } from "../api.ts";
import { save as download, zip } from "../cards/index.ts";
import { month, plural, today, withDay } from "../dates.ts";
import { Link } from "../router.tsx";
import { Bones, Button, copy, Empty, Head, Problem, StatusTag, toast } from "../ui.tsx";
import { film, filled } from "../video/film.ts";
import { blanksIn } from "./content-sheet.tsx";
import { Bar, Still, stopped, useMaking, videoName } from "./video-maker.tsx";

type Piece = Rec<"content">;
export const caption = (c: Piece) => [c.caption, c.cta].map((s) => filled(c, s.trim())).filter(Boolean).join("\n\n");

export default function Videos() {
  const { data, error, reload } = useList("content"), making = useMaking(), [doing, setDoing] = useState(""), [saved, setSaved] = useState<string[]>([]);
  const all = (data ?? []).filter((c) => c.video && !["published", "parked"].includes(c.status)).sort((a, b) => (a.scheduled_for ?? "9").localeCompare(b.scheduled_for ?? "9"));
  const months = [...new Set(all.map((c) => c.scheduled_for?.slice(0, 7) ?? ""))], busy = making.k !== null;
  const one = async (c: Piece) => { setDoing(c.title); try { download(await making.make(film(c)), videoName(c)); setSaved((s) => [...s, c.id]); } catch (e) { if (!stopped(e)) say(e); } finally { setDoing(""); } };
  const many = async (cs: Piece[], name: string) => {
    const out: { name: string; blob: Blob }[] = [];
    try {
      for (const [i, c] of cs.entries()) { setDoing(`${i + 1} of ${cs.length}, ${c.title}`); out.push({ name: videoName(c), blob: await making.make(film(c)) }); }
      out.push({ name: "captions.txt", blob: new Blob([cs.map((c) => `${c.scheduled_for ? withDay(c.scheduled_for) : "No day yet"}: ${c.title}\n${videoName(c)}\n\n${caption(c)}`).join("\n\n\n")]) });
      download(await zip(out), name); setSaved((s) => [...s, ...cs.map((c) => c.id)]); toast(`${plural(cs.length, "video")} saved, with a file of captions`);
    } catch (e) { if (!stopped(e)) say(e); } finally { setDoing(""); }
  };
  return <><Head title="Videos">Made here, with no filming. Watch each one, save it, then schedule it on Instagram and TikTok.</Head>
    {error && !data ? <Problem retry={reload}>{error}</Problem> : !data ? <Bones n={3} h={220} /> : !all.length ? <Empty title="No videos waiting" action={<Link className="btn" to="/content">Open Content</Link>}>Open a Reel, TikTok or Short and choose “Make it here” to turn its script into a video.</Empty> : <div className="stack loose">
      {busy && <div className="card v-doing" role="status"><b>{doing}</b><Bar k={making.k!} label="Making it" stop={making.stop} /></div>}
      {months.map((m) => { const cs = all.filter((c) => (c.scheduled_for?.slice(0, 7) ?? "") === m), ready = cs.filter((c) => !blanksIn(c).length), title = m ? month(m + "-15") : "No day yet";
        return <section className="stack" key={m}><div className="row between wrap"><h2>{title}</h2><Button sm disabled={busy || !ready.length} onClick={() => void many(ready, `sinced-videos-${m || "undated"}.zip`)}><Download aria-hidden />Save all {ready.length}</Button></div>
          <div className="v-grid">{cs.map((c) => <article className="card v-item" key={c.id}><Link to={`/content/${c.id}?shoot=1`} aria-label={`Watch ${c.title}`}><Still c={c} /></Link>
            <div className="stack tight"><b>{c.title}</b><span className={`small ${c.scheduled_for && c.scheduled_for < today() ? "v-late" : "soft"}`}>{c.scheduled_for ? `${c.scheduled_for < today() ? "Was due " : ""}${withDay(c.scheduled_for)}` : "No day yet"}, {Math.round(film(c).total)} seconds</span><div><StatusTag status={c.status} /></div></div>
            <div className="row wrap"><Button sm disabled={busy || !!blanksIn(c).length} aria-label={`Save ${c.title}`} onClick={() => void one(c)}>{saved.includes(c.id) ? <Tick aria-hidden /> : <Download aria-hidden />}{saved.includes(c.id) ? "Saved" : "Save"}</Button><Button sm kind="plain" aria-label={`Copy the caption for ${c.title}`} onClick={() => void copy(caption(c), "Caption copied")}>Caption</Button></div></article>)}</div></section>; })}
    </div>}</>;
}
