// The advisor: ask in your own words, see what the answer stands on, and turn
// it into a draft. The server keeps both sides of the conversation.
import { ArrowRight, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PLATFORMS, type Platform, type Rec } from "../../../shared/schema.ts";
import { add, api, refresh, say, useGet, useJob, useList } from "../api.ts";
import { Link } from "../router.tsx";
import { AIButton, Bones, Button, Head, Md, Problem, Select, TextField, toast, Working } from "../ui.tsx";
import "./advisor.css";

type Msg = Rec<"message">;
const ASK = ["What should I post today?", "What is stopping people from downloading?", "What should I test next?", "What audience should I focus on?", "Which content pattern is working?", "Which feature could create a viral loop?", "Why did this campaign underperform?"];
const DRAFT = "growth.advisor.draft", MADE = "growth.advisor.made";
const kept = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const keep = (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };

export default function Advisor() {
  const { data, error, reload } = useList("message"), status = useGet<{ ai: { ready: boolean; how: string } }>("/status").data, [text, setText] = useState(() => kept(DRAFT)), box = useRef<HTMLTextAreaElement>(null), first = useRef(true), asked = useRef(false), sending = useRef(false);
  const show = (id: string | undefined, behavior: ScrollBehavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") => setTimeout(() => document.getElementById(`m-${id}`)?.scrollIntoView({ block: "start", behavior }), 60);
  const job = useJob("advisor", (o) => show(o.ids[0]));
  const talk = data ?? [], last = talk.at(-1), stuck = !job.running && last?.role === "you" ? last : null;
  useEffect(() => { if (asked.current && last?.role === "you") { asked.current = false; show(last.id); } });
  useEffect(() => keep(DRAFT, text), [text]);
  useEffect(() => { if (data?.length && first.current) { first.current = false; if (data.length > 2) show(data.findLast((m) => m.role === "you")?.id, "auto"); } }, [data]);
  const ask = async (q: string) => {
    q = q.trim(); if (!q || job.running || sending.current) return;
    sending.current = true;
    try {
      // The words stay in the box until the question is on its way
      if (!(await job.start("advisor", { question: q }))) { if (!stuck) setText((t) => t || q); return; }
      setText((t) => (t.trim() === q ? "" : t));
      // The server saved the question itself, so an unanswered copy would show twice
      if (stuck && stuck.body === q) await api(`/r/message/${stuck.id}`, "DELETE").catch(() => {});
      await refresh("/r/message"); asked.current = true;
    } catch (e) { say(e); } finally { sending.current = false; }
  };
  const clear = async () => {
    const ids = talk.map((m) => m.id);
    try { for (const id of ids) await api(`/r/message/${id}`, "DELETE"); await refresh("/r/message"); toast("Conversation cleared", { label: "Undo", do: () => void (async () => { for (const id of ids) await api(`/r/message/${id}/undelete`, "POST"); await refresh("/r/message"); })().catch(say) }); } catch (e) { await refresh("/r/message"); say(e); }
  };
  if (error && !data) return <Problem retry={reload}>{error}</Problem>;
  if (!data) return <Bones n={3} />;
  return <>
    <Head title="Advisor" actions={talk.length > 0 && !job.running && <Button onClick={clear}>Clear conversation</Button>}>It has read everything in this workspace: the numbers, content, campaigns, experiments and strategy. It answers from those, and says when it can’t.</Head>
    {status && !status.ai.ready && <div style={{ marginBottom: 16 }}><Problem>{status.ai.how} <Link to="/settings">Open connections</Link></Problem></div>}
    <div className="a-page"><div className="a-talk">
      {!talk.length && !job.running && <div className="a-first">{ASK.map((q) => <button key={q} className="a-ask" onClick={() => ask(q)}>{q}</button>)}</div>}
      {talk.map((m) => (m.role === "you" ? <div className="a-you" key={m.id} id={`m-${m.id}`}>{m.body}</div> : <Answer key={m.id} m={m} />))}
      {job.running && <Working job={job} label="Reading everything" />}
      {stuck && <div className="notice bad" role="alert" style={{ alignItems: "center", flexWrap: "wrap" }}><span className="grow">{job.error ?? "No answer arrived for this one."} Your question is still here.</span><Button sm onClick={() => ask(stuck.body)}>Ask again</Button><Button sm kind="plain" onClick={() => { setText(stuck.body); job.clear(); box.current?.focus(); }}>Change it</Button></div>}
      {!stuck && job.error && <Working job={job} />}
      <div className="a-write">
        {talk.length > 0 && <div className="a-more" role="group" aria-label="Suggested questions">{ASK.filter((q) => q !== last?.body && !talk.slice(-4).some((m) => m.body === q)).slice(0, 5).map((q) => <Button key={q} sm disabled={job.running} onClick={() => ask(q)}>{q}</Button>)}</div>}
        <form className="a-box" onSubmit={(e) => { e.preventDefault(); void ask(text); }}><textarea ref={box} rows={1} aria-label="Your question" placeholder={talk.length ? "Ask a follow-up" : "Or ask your own"} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }} /><Button icon kind="main" type="submit" aria-label="Ask" disabled={!text.trim() || job.running}><ArrowUp aria-hidden /></Button></form>
      </div></div>
      <aside className="a-side"><Note /></aside>
    </div>
  </>;
}
function Note() {
  const { data, error, reload } = useGet<{ text: string }>("/note");
  return <section className="card stack"><h2>What the advisor should know</h2><p className="soft">Things no number shows: how much time you have, what you hate making, what you already tried.</p>
    {error && !data ? <Problem retry={reload}>{error}</Problem> : !data ? <Bones n={1} h={90} /> : <TextField keep="note/advisor/text" label="Your note" multiline value={data.text} limit={4000} placeholder="I have about four hours a week and I don’t want to be on camera." onSave={(t) => api("/note", "PUT", { text: t.slice(0, 4000) }).then(() => refresh("/note"))} />}<p className="soft small">Saves by itself. It’s read with every question.</p></section>;
}

const listy = (l: string) => /^\s*([-*]|\d+[.)]) /.test(l);
/** A blank line wherever a paragraph meets a list or another line, which is how Md tells them apart */
const spaced = (t: string) => t.split("\n").reduce((out, l, i, all) => out + (i ? (l.trim() && all[i - 1]!.trim() && !(listy(l) && listy(all[i - 1]!)) ? "\n\n" : "\n") : "") + l, "");
const SURE = { low: ["Low confidence", 1], medium: ["Some confidence", 2], high: ["High confidence", 3] } as const;
function Answer({ m }: { m: Msg }) {
  const sure = m.confidence && SURE[m.confidence];
  return <article className="a-them" id={`m-${m.id}`} aria-label="Advisor">
    <Md>{spaced(m.body)}</Md>
    {sure && <div className="a-sure"><span aria-hidden>{[1, 2, 3].map((n) => <i key={n} className={n <= sure[1] ? "on" : ""} />)}</span>{sure[0]}</div>}
    {m.actions.length > 0 && <div className="stack" style={{ gap: 8 }}>{m.actions.map((a, i) => <Action key={i} id={`${m.id}-${i}`} a={a} m={m} />)}</div>}
    {(m.evidence.length > 0 || m.unknowns.length > 0) && <div className="a-basis"><div><h3>What this is based on</h3>{m.evidence.length ? <ul>{m.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul> : <p className="soft">Nothing measured. Treat it as an opinion.</p>}</div>{m.unknowns.length > 0 && <div><h3>What would change it</h3><ul>{m.unknowns.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}</div>}
  </article>;
}
type Made = { type: string; id: string };
const made = (): Record<string, Made> => { try { return JSON.parse(kept(MADE) || "{}"); } catch { return {}; } };
const DO = { content: "Write a draft", campaign: "Plan it", experiment: "Design it", none: "" } as const;
const guess = (s: string): Platform => ([[/tiktok/i, "tiktok"], [/thread/i, "threads"], [/reddit|subreddit/i, "reddit"], [/linkedin/i, "linkedin"], [/carousel|slides/i, "carousel"], [/stor(y|ies) (sticker|poll|frame)|instagram stor/i, "story"], [/youtube|short\b/i, "short"], [/reel|video/i, "reel"], [/promotional text|app store/i, "appstore"], [/static|single image|post\b/i, "post"]] as [RegExp, Platform][]).find(([re]) => re.test(s))?.[1] ?? "reel";
function Action({ id, a, m }: { id: string; a: Msg["actions"][number]; m: Msg }) {
  const [done, setDone] = useState<Made | undefined>(() => made()[id]), [platform, setPlatform] = useState<Platform>(() => guess(`${a.label} ${a.brief}`));
  const finish = (x: Made) => { keep(MADE, JSON.stringify({ ...made(), [id]: x })); setDone(x); };
  const job = useJob(`advisor-${id}`, (o) => finish({ type: o.type, id: o.ids[0] }));
  const run = () => { const brief = `${a.label}\n${a.brief}`.slice(0, 4000); return job.start(a.kind, a.kind === "content" ? { platform, brief, count: 1 } : { brief }); };
  const later = async () => { try { const r = await add("recommendation", { title: a.label, why: a.brief, action: "", kind: "test", evidence: m.evidence.slice(0, 4), confidence: m.confidence ?? "low", origin: "ai" }); finish({ type: "today", id: r.id }); toast("Added to Today"); } catch (e) { say(e); } };
  return <div className="card a-act"><div className="row between wrap"><b className="grow" style={{ flexBasis: 200 }}>{a.label}</b>
    {done ? <Link className="btn sm" to={done.type === "today" ? "/" : `/${done.type === "content" ? "content" : `${done.type}s`}/${done.id}`}>{done.type === "today" ? "See it on Today" : "Open the draft"}<ArrowRight aria-hidden /></Link>
      : a.kind === "none" ? <Button sm onClick={later}>Add to Today</Button>
      : <div className="row">{a.kind === "content" && <Select hideLabel label="Where it’s for" value={platform} options={Object.entries(PLATFORMS) as [Platform, string][]} onChange={setPlatform} />}<AIButton sm disabled={job.running} onClick={run}>{DO[a.kind]}</AIButton></div>}</div>
    {a.brief && <details className="soft"><summary>What it would be asked to do</summary><p>{a.brief}</p></details>}<Working job={job} label={a.kind === "content" ? "Writing" : a.kind === "campaign" ? "Planning" : "Designing"} /></div>;
}
