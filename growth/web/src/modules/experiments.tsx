// Experiments: a guess, one number, and a rule written before looking. Everything else is just trying something, and says so.
import { ArrowRight, Check as Tick, Circle, Copy, Lock, Plus, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PLATFORMS, type Rec } from "../../../shared/schema.ts";
import { add, api, drop, edit, say, useJob, useList } from "../api.ts";
import { addDays, daysBetween, plural, relative, short, today, withDay } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Empty, Field, Head, Problem, Segmented, Select, Sheet, StatusTag, TextField, toast, Working } from "../ui.tsx";
import { copyOf, DateField, Gone, History, Prose, Rate, Refine, Rich, useDraft, useRefine } from "./strategy.tsx";
import "./experiments.css";

type E = Rec<"experiment">;
type Outcome = NonNullable<E["outcome"]>;
/** Same sum as iceScore in server/numbers.ts, out of 125 */
export const ice = (e: Pick<E, "impact" | "confidence" | "ease">) => e.impact * e.confidence * e.ease;
const save = (id: string, d: Partial<E>) => edit("experiment", id, d).catch(say);

// Lines like _Unlocked 3 Jan: …_ live at the end of the decision rule, so the record itself remembers what happened to it
const NOTE = /^_(?:Unlocked|Started)\b.*_$/;
export const splitRule = (rule: string) => { const l = rule.split("\n"); return { rule: l.filter((x) => !NOTE.test(x.trim())).join("\n").trimEnd(), notes: l.map((x) => x.trim()).filter((x) => NOTE.test(x)) }; };
const joinRule = (rule: string, notes: string[]) => [rule.trimEnd(), ...(notes.length ? ["", ...notes] : [])].join("\n").trim();

/** What separates an experiment from posting something and hoping */
export function readiness(e: E) {
  const rule = splitRule(e.decision_rule).rule, m = e.metric.trim();
  return [
    { ok: /\bbecause\b/i.test(e.hypothesis), need: "a hypothesis with a because", have: "A hypothesis that says why", how: "Write it as “If we…, then…, because…”. The because is the part you learn from." },
    { ok: !!m && !/[;\n]/.test(m), need: "one number to watch", have: "One number to watch", how: "With several numbers, one of them always looks good. Pick the one that decides." },
    { ok: !!rule.trim(), need: "a decision rule", have: "A decision rule, written before starting", how: "Say which result means yes, which means no, and what you’ll do in between." },
    { ok: !!e.sample_needed, need: "a sample size", have: `A sample size, ${e.sample_needed ?? 0}`, how: "How many people or posts before the result means anything." },
    { ok: !!e.ends && (e.status !== "backlog" || e.ends > today()), need: "an end date", have: `An end date, ${e.ends ? short(e.ends) : ""}`, how: e.ends ? "The one it has is already past. Pick a day to stop and look." : "Pick a day to stop and look, or it’ll run until you like the answer." },
  ];
}
const missing = (e: E) => readiness(e).filter((r) => !r.ok).map((r) => r.need);
const listed = (xs: string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
/** A started one stays “just trying something” even if the gaps are filled in later */
export const trying = (e: E) => e.status !== "backlog" && (splitRule(e.decision_rule).notes.some((n) => n.startsWith("_Started")) || !e.sample_needed || !splitRule(e.decision_rule).rule.trim());
const unlocked = (e: E) => splitRule(e.decision_rule).notes.some((n) => n.startsWith("_Unlocked"));
const enough = (e: E) => !!e.sample_needed && (e.sample_so_far ?? 0) >= e.sample_needed;
/** The honest answer. Under the sample it's always too early, whatever was picked */
export function verdict(e: E): { text: string; tone: string } {
  if (e.status === "stopped") return { text: "Stopped early", tone: "var(--outline)" };
  if (trying(e)) return { text: { won: "Looked promising", lost: "Didn’t look promising", unclear: "Can’t tell" }[e.outcome ?? "unclear"], tone: "var(--quiet)" };
  if (!enough(e)) return { text: "Too early to tell", tone: "var(--amber)" };
  return { won: { text: "Yes", tone: "var(--green)" }, lost: { text: "No", tone: "var(--red)" }, unclear: { text: "Can’t tell", tone: "var(--amber)" } }[e.outcome ?? "unclear"];
}
const Verdict = ({ e }: { e: E }) => { const v = verdict(e); return <span className="chip"><i className="dot" style={{ background: v.tone }} />{v.text}</span>; };
const Kind = ({ e }: { e: E }) => trying(e) ? <span className="chip" title="It started without everything an experiment needs, so it can’t prove anything">Just trying something</span> : unlocked(e) && e.status !== "backlog" ? <span className="chip" title="The rule was changed after it started">Weaker: rule changed midway</span> : null;

function Sample({ e, big }: { e: E; big?: boolean }) {
  const so = e.sample_so_far ?? 0, need = e.sample_needed ?? 0, left = e.ends ? daysBetween(today(), e.ends) : null, late = left !== null && left < 0;
  return <div className="ex-sample"><div className="row between wrap"><span className={big ? "big num" : "num"}>{need ? `${so} of ${need}` : `${so} counted`}</span><b>{!need ? "No sample size, so it can’t prove anything" : enough(e) ? "Enough to decide" : "Too early to tell"}</b></div>
    {need > 0 && <div className="ex-track" role="progressbar" aria-label="Sample" aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(so, need)}><i style={{ width: `${Math.min(100, (so / need) * 100)}%` }} /></div>}
    <span className="small">{left === null ? "No end date" : late ? `Its last day was ${short(e.ends!)}` : left === 0 ? "Last day today" : `${plural(left, "day")} left`}{need > so && need > 0 ? `, ${need - so} to go` : ""}</span></div>;
}
function Counting({ e }: { e: E }) {
  // Fast clicks count from the last click, not from whatever the server has answered so far
  const so = e.sample_so_far ?? 0, want = useRef(so), saving = useRef(0);
  const by = (n: number) => { want.current = Math.max(0, (saving.current ? want.current : so) + n); saving.current++; void save(e.id, { sample_so_far: want.current }).finally(() => { saving.current--; }); };
  return <div className="row ex-count"><Button aria-label="One fewer" disabled={!so} onClick={() => by(-1)}>−1</Button><Button aria-label="One more" onClick={() => by(1)}>+1</Button></div>;
}

// ── Starting and stopping ──
async function start(e: E) {
  const gaps = missing(e), was = { status: e.status, starts: e.starts, decision_rule: e.decision_rule, sample_so_far: e.sample_so_far }, r = splitRule(e.decision_rule);
  try {
    await edit("experiment", e.id, { status: "running", starts: today(), sample_so_far: e.sample_so_far ?? 0, decision_rule: gaps.length ? joinRule(r.rule, [...r.notes, `_Started ${short(today())} without ${listed(gaps)}, so this is just trying something._`]) : e.decision_rule });
    toast(gaps.length ? "Started, as just trying something" : "Started. The rule is locked", { label: "Undo", do: () => void save(e.id, was) });
  } catch (x) { say(x); }
}
/** Finishing or stopping writes today over the planned last day. The history still has it, so reopening brings it back if it's still ahead */
async function reopen(e: E) {
  const was = { status: e.status, outcome: e.outcome, ends: e.ends };
  try {
    const old = (await api<{ data: E }[]>(`/r/experiment/${e.id}/revisions`)).find((r) => r.data.status === "running")?.data.ends, ends = old && old > today() ? old : null;
    await edit("experiment", e.id, { status: "running", outcome: null, ends });
    toast(ends ? `Running again, until ${short(ends)}` : "Running again. Choose a new last day for it", { label: "Undo", do: () => void save(e.id, was) });
  } catch (x) { say(x); }
}
const shelve = (e: E) => { const was = { status: e.status, starts: e.starts, ends: e.ends, outcome: e.outcome, decision_rule: e.decision_rule }; return save(e.id, { status: "backlog", starts: null, outcome: null, decision_rule: splitRule(e.decision_rule).rule }).then(() => toast("Back in the backlog", { label: "Undo", do: () => void save(e.id, was) })); };
const again = async (e: E) => { try { const c = await add("experiment", { ...copyOf(e), name: `${e.name}, again`, status: "backlog", starts: null, ends: null, outcome: null, result: "", learnings: "", next_action: "", sample_so_far: 0, decision_rule: splitRule(e.decision_rule).rule, origin: "you" }); go(`/experiments/${c.id}`); toast("Copied to the backlog. The dates and results are cleared"); } catch (x) { say(x); } };

function Ready({ e }: { e: E }) {
  const all = readiness(e), gaps = all.filter((r) => !r.ok);
  return <section className={`ex-ready ${gaps.length ? "" : "ok"}`} aria-label="Is it ready?"><h3>{gaps.length ? `Not an experiment yet. It needs ${listed(gaps.map((g) => g.need))}.` : "Ready. This can teach you something."}</h3>
    <ul>{all.map((r) => <li key={r.need} className={r.ok ? "ok" : ""}>{r.ok ? <Tick aria-hidden /> : <Circle aria-hidden />}<div><b>{r.ok ? r.have : r.need[0]!.toUpperCase() + r.need.slice(1)}</b><span className="vh">{r.ok ? ", done" : ", missing"}</span>{!r.ok && <p>{r.how}</p>}</div></li>)}</ul>
    <div className="row wrap"><Button kind={gaps.length ? undefined : "main"} onClick={() => start(e)}>{gaps.length ? "Start anyway, as just trying something" : "Start it today"}</Button>{!gaps.length && <span className="small soft">Starting locks the number, the rule and the sample.</span>}</div></section>;
}

/** The number, the rule and the sample. Agreed before starting, then locked */
function Deal({ e }: { e: E }) {
  const running = e.status !== "backlog", [free, setFree] = useState(false), [asking, setAsking] = useState(false), [why, setWhy] = useState(""), { rule, notes } = splitRule(e.decision_rule);
  const unlock = async () => { try { await edit("experiment", e.id, { decision_rule: joinRule(rule, [...notes, `_Unlocked ${short(today())}, after it started: ${why.replace(/[_\s]+/g, " ").trim()}_`]) }); setAsking(false); setWhy(""); setFree(true); } catch (x) { say(x); } };
  const Notes = notes.length > 0 && <div className="notice warn"><div className="stack tight">{notes.map((n, i) => <p key={i}>{n.slice(1, -1)}</p>)}</div></div>;
  if (!running || free) return <div className="stack">
    {free && <div className="notice warn"><div className="grow">Unlocked. Whatever this shows now counts for less.</div><Button sm onClick={() => setFree(false)}><Lock aria-hidden />Lock again</Button></div>}
    <TextField multiline label="The one number to watch" value={e.metric} keep={`experiment/${e.id}/metric`} onSave={(metric) => save(e.id, { metric })} placeholder="Sends per 1,000 views" />
    <Prose label="Decision rule" value={rule} keep={`experiment/${e.id}/decision_rule`} onSave={(v) => save(e.id, { decision_rule: joinRule(v, notes) })} placeholder="Which result means yes, which means no, and what you’ll do in between. Write it before you start, while you don’t know the answer." />
    <NumberField label="Sample needed" hint="Of whatever you’re counting: people, posts, installs" value={e.sample_needed} keep={`experiment/${e.id}/sample_needed`} onSave={(sample_needed) => save(e.id, { sample_needed })} />{Notes}
  </div>;
  return <div className="ex-deal stack"><div className="row between wrap"><span className="row small"><Lock aria-hidden />Locked {e.starts ? `on ${short(e.starts)}, when it started` : "since it started"}</span>{!asking && <Button sm kind="plain" onClick={() => setAsking(true)}>Change it anyway</Button>}</div>
    {asking && <div className="notice warn"><div className="stack grow"><p><b>This weakens the result.</b> Once you’ve seen some numbers, it’s easy to move the line to where they already are. You can still change it, and the reason stays on the record.</p><Field label="Why does it need to change?"><textarea className="input" rows={1} autoFocus value={why} onChange={(x) => setWhy(x.target.value)} /></Field><div className="row"><Button sm disabled={!why.trim()} onClick={unlock}>Unlock</Button><Button sm kind="plain" onClick={() => setAsking(false)}>Leave it locked</Button></div></div></div>}
    <dl><div><dt>The one number</dt><dd>{e.metric || "None was chosen"}</dd></div><div><dt>Decision rule</dt><dd>{rule ? <Rich>{rule}</Rich> : "None was written"}</dd></div><div><dt>Sample needed</dt><dd>{e.sample_needed || "Not set"}</dd></div></dl>{Notes}</div>;
}
const NumberField = ({ label, value, onSave, hint, keep }: { keep: string; label: string; value: number | null; onSave: (n: number | null) => unknown; hint?: ReactNode }) => <TextField type="number" keep={keep} label={label} hint={hint} value={value === null ? "" : String(value)} onSave={(v) => (v === "" ? onSave(null) : /^\d+$/.test(v) ? onSave(Number(v)) : toast("Use a whole number, 0 or more."))} />;

// ── Finishing: four questions, saved together at the end ──
type Draft = { step: number; outcome: Outcome | null; result: string; learnings: string; next: string };
function Finish({ e, onDone, onCancel }: { e: E; onDone: () => void; onCancel: () => void }) {
  const [raw, setRaw] = useDraft(`finish.${e.id}`), d: Draft = raw ? JSON.parse(raw) : { step: 0, outcome: null, result: e.result, learnings: e.learnings, next: "" }, put = (x: Partial<Draft>) => setRaw(JSON.stringify({ ...d, ...x }));
  const top = useRef<HTMLHeadingElement>(null), loose = trying(e), can = loose || enough(e), outcome = can ? d.outcome : "unclear", { rule } = splitRule(e.decision_rule);
  useEffect(() => { top.current?.focus(); top.current?.scrollIntoView({ block: "nearest" }); }, [d.step]);
  const finish = async () => {
    const was = { status: e.status, ends: e.ends, outcome: e.outcome, result: e.result, learnings: e.learnings, next_action: e.next_action };
    try { await edit("experiment", e.id, { status: "done", ends: today(), outcome, result: d.result.trim(), learnings: d.learnings.trim(), next_action: d.next.trim() }); setRaw(""); onDone(); toast("Finished and saved", { label: "Undo", do: () => { void save(e.id, was); setRaw(JSON.stringify(d)); } }); } catch (x) { say(x); }
  };
  const text = (k: "result" | "learnings" | "next", label: string, ph: string) => <textarea className="input" rows={4} aria-label={label} placeholder={ph} value={d[k]} onChange={(x) => put({ [k]: x.target.value })} />;
  const steps = [
    { q: "What’s the answer?", ok: !!outcome, body: <>
      {rule ? <div className="ex-rule"><b className="small soft">{unlocked(e) ? "The rule, changed after it started" : "The rule you wrote before starting"}</b><Rich>{rule}</Rich></div> : <p className="soft">No rule was written before starting, so this is an impression, not a result.</p>}
      <NumberField label={`How many did you count?${e.sample_needed ? ` It needed ${e.sample_needed}` : ""}`} value={e.sample_so_far} keep={`experiment/${e.id}/sample_so_far`} onSave={(n) => save(e.id, { sample_so_far: n })} />
      {can ? <div className="ex-pick" role="group" aria-label="Answer">{([["won", loose ? "Looked promising" : "Yes", loose ? "Worth testing properly" : "The rule’s yes was met"], ["lost", loose ? "Didn’t look promising" : "No", loose ? "Probably not worth more time" : "The rule’s no was met"], ["unclear", "Can’t tell", loose ? "It could be luck either way" : "It landed in between"]] as const).map(([v, t, s]) => <button key={v} type="button" aria-pressed={outcome === v} onClick={() => put({ outcome: v })}><b>{t}</b><span>{s}</span></button>)}</div>
        : <div className="notice warn"><div><b>Too early to tell.</b> It has {e.sample_so_far ?? 0} of {e.sample_needed}. With this few, luck looks the same as a result, so it can’t be a yes or a no. You can keep it running, or finish and write down what you noticed.</div></div>}</> },
    { q: "What happened?", ok: !!d.result.trim(), body: <><p className="soft">Just the numbers, before any opinion.{e.metric && <> You were watching: {e.metric}</>}</p>{text("result", "Result", "Guess videos: median 640 views over 12. Plain videos: median 410 over 12.")}</> },
    { q: "What did you learn?", ok: !!d.learnings.trim(), body: <><p className="soft">One or two sentences you’d want to read in six months.{!can && " Being short of the sample can be the lesson: was it too slow, or too big an ask?"}</p>{text("learnings", "Learning", "People send the guess when the thing is embarrassing, not when it’s sweet.")}</> },
    { q: "What will you do about it?", ok: true, body: <><p className="soft">The next thing worth doing or testing. You can turn it into a new experiment straight after.</p>{text("next", "Next action", "Test the embarrassing ones against the sweet ones, 12 videos each.")}{e.next_action && e.next_action !== d.next && <p className="soft small">Before it started you’d written: {e.next_action} <button className="ex-use" onClick={() => put({ next: e.next_action })}>Use that</button></p>}</> },
  ], s = steps[Math.min(d.step, 3)]!, last = d.step >= 3;
  return <section className="ex-finish stack loose"><div><span className="soft small num">{d.step + 1} of 4</span><h2 ref={top} tabIndex={-1}>{s.q}</h2></div>{s.body}
    <div className="row wrap">{last ? <Button kind="main" onClick={finish}>Finish the experiment</Button> : <Button kind="main" disabled={!s.ok} onClick={() => put({ step: d.step + 1, outcome })}>Next</Button>}{d.step > 0 && <Button onClick={() => put({ step: d.step - 1 })}>Back</Button>}<Button kind="plain" onClick={onCancel}>Not yet, keep it running</Button></div></section>;
}

const followUp = (e: E) => `This follows on from “${e.name}”. Result: ${verdict(e).text}. ${e.result}\nWhat we learned: ${e.learnings}\nWhat to test next: ${e.next_action}`;
function Ending({ e, busy, design }: { e: E; busy: boolean; design: (brief: string, campaign: string | null) => unknown }) {
  const byHand = async () => { try { const n = await add("experiment", { name: e.next_action.split(/[.\n]/)[0]!.slice(0, 80), problem: e.learnings, change: e.next_action, audience: e.audience, campaign_id: e.campaign_id, origin: "you" }); go(`/experiments/${n.id}`); toast("A new experiment, ready to fill in"); } catch (x) { say(x); } };
  const v = verdict(e), short_ = !trying(e) && !enough(e);
  return <section className="stack loose"><div className={`ex-end ${trying(e) ? "loose" : ""}`}><span className="small">{trying(e) ? "Just trying something" : `${e.sample_so_far ?? 0} of ${e.sample_needed} counted`}{e.ends && `, ended ${short(e.ends)}`}</span><h2>{v.text}</h2>{short_ && e.status === "done" && <p>It ended before the sample was reached. Treat this as a note, not a result.</p>}</div>
    <TextField multiline label="What happened" value={e.result} keep={`experiment/${e.id}/result`} onSave={(result) => save(e.id, { result })} placeholder="Just the numbers" /><TextField multiline label="What we learned" value={e.learnings} keep={`experiment/${e.id}/learnings`} onSave={(learnings) => save(e.id, { learnings })} placeholder="One or two sentences for later" />
    <div className="stack"><TextField multiline label="What to do next" value={e.next_action} keep={`experiment/${e.id}/next_action`} onSave={(next_action) => save(e.id, { next_action })} placeholder="The next thing worth testing" />{e.next_action.trim() && <div className="row wrap"><AIButton kind="main" disabled={busy} onClick={() => design(followUp(e), e.campaign_id)}>Turn it into a new experiment</AIButton><Button onClick={byHand}>Set it up myself</Button></div>}</div></section>;
}

function Open({ e, onClose, busy, design }: { e: E; onClose: () => void; busy: boolean; design: (brief: string, campaign: string | null) => unknown }) {
  const camps = useList("campaign").data ?? [], started = e.status !== "backlog", over = e.status === "done" || e.status === "stopped", locked = started ? ["metric", "decision_rule", "sample_needed"] : [];
  const r = useRefine("experiment", e, locked), [finishing, setFinishing] = useState(() => !!localStorage.getItem(`growth.draft.finish.${e.id}`)), set = (d: Partial<E>) => save(e.id, d);
  const stop = () => { const was = { status: e.status, ends: e.ends }; return set({ status: "stopped", ends: today() }).then(() => toast("Stopped, with no result", { label: "Undo", do: () => void set(was) })); };
  const Dates = <><div className="ex-dates">{started && <DateField label="Started" value={e.starts} onSave={(starts) => set({ starts })} />}<DateField label={over ? "Ended" : "Ends"} value={e.ends} onSave={(ends) => set({ ends })} />{!started && <div className="row wrap">{[14, 28, 42].map((n) => <Button sm key={n} onClick={() => set({ ends: addDays(today(), n) })}>{n / 7} weeks</Button>)}</div>}</div>{e.starts && e.ends && e.ends < e.starts && <p className="small" style={{ color: "var(--red)" }}>It ends before it starts.</p>}</>;
  return <Sheet title={e.status === "done" ? "Finished experiment" : e.status === "running" ? "Running experiment" : e.status === "stopped" ? "Stopped experiment" : "Experiment"} onClose={onClose} foot={<>
    <Button sm kind="plain" onClick={() => again(e)}><Copy aria-hidden />{over ? "Run it again" : "Duplicate"}</Button>
    {e.status === "running" && <><Button sm kind="plain" onClick={stop}>Stop without a result</Button><Button sm kind="plain" onClick={() => shelve(e)}>Back to backlog</Button></>}
    {over && <Button sm kind="plain" onClick={() => reopen(e)}><Undo2 aria-hidden />Reopen</Button>}
    <span className="grow" /><Button sm kind="plain" className="danger" onClick={() => { onClose(); void drop("experiment", e.id, `Deleted “${e.name}”`); }}><Trash2 aria-hidden />Delete</Button></>}>
    {finishing && e.status === "running" ? <Finish e={e} onDone={() => setFinishing(false)} onCancel={() => setFinishing(false)} /> : <div className="stack loose">
      <div className="stack" inert={r.job.running}><div className="st-doc"><TextField multiline label="Name" value={e.name} keep={`experiment/${e.id}/name`} onSave={(v) => (v.trim() ? set({ name: v.trim() }) : toast("It needs a name, so the old one stays."))} /></div><div className="row wrap"><StatusTag status={e.status} /><Kind e={e} />{e.origin === "ai" && <span className="chip">Written by AI</span>}</div></div>
      {e.status === "running" && <section className={`ex-run ${trying(e) ? "loose" : ""}`}><Sample e={e} big /><div className="row wrap"><Counting e={e} /><Button kind="main" onClick={() => setFinishing(true)}>Finish it<ArrowRight aria-hidden /></Button></div></section>}
      {over && <Ending e={e} busy={busy} design={design} />}
      {!started && <Ready e={e} />}
      <Refine r={r} placeholder={started ? "Ask for a change. The rule stays as it is" : "Ask for a change, like “make it doable in two weeks”"} />
      <div className="stack loose" inert={r.job.running}>
        <section className="stack"><h2>The idea</h2>
          <TextField multiline label="Hypothesis" value={e.hypothesis} keep={`experiment/${e.id}/hypothesis`} onSave={(hypothesis) => set({ hypothesis })} placeholder="If we…, then…, because…" />
          <TextField multiline label="The problem behind it" value={e.problem} keep={`experiment/${e.id}/problem`} onSave={(problem) => set({ problem })} />
          <TextField multiline label="Who it’s about" value={e.audience} keep={`experiment/${e.id}/audience`} onSave={(audience) => set({ audience })} />
          <TextField multiline label="What we’ll change" value={e.change} keep={`experiment/${e.id}/change`} onSave={(change) => set({ change })} />
          <TextField multiline label="What we expect" value={e.expected} keep={`experiment/${e.id}/expected`} onSave={(expected) => set({ expected })} /></section>
        <section className="stack"><h2>How we’ll know</h2><Deal key={e.status} e={e} /><Prose label="How to run it" value={e.method} keep={`experiment/${e.id}/method`} onSave={(method) => set({ method })} placeholder="Steps, one per line" />{Dates}</section>
        {!started && <><section><h2>Is it worth it?</h2><p className="soft" style={{ margin: "4px 0 10px" }}>Multiplied together, these rank the backlog. This one scores <b className="num">{ice(e)}</b> of 125.</p>
          <Rate label="Impact" hint="How much it matters if it works" value={e.impact} onChange={(impact) => set({ impact })} /><Rate label="Confidence" hint="How sure you are that it will" value={e.confidence} onChange={(confidence) => set({ confidence })} /><Rate label="Ease" hint="How quick it is to run" value={e.ease} onChange={(ease) => set({ ease })} /></section>
          <TextField multiline label="First step" value={e.next_action} keep={`experiment/${e.id}/next_action`} onSave={(next_action) => set({ next_action })} /></>}
        <div className="stack tight"><Select label="Part of a campaign" value={e.campaign_id ?? ""} options={[["", "None"], ...camps.map((c) => [c.id, c.name] as const)]} onChange={(v) => set({ campaign_id: v || null })} />{e.campaign_id && <Link className="btn sm" style={{ justifySelf: "start" }} to={`/campaigns/${e.campaign_id}`}>Open the campaign</Link>}</div>
      </div>
      <History type="experiment" rec={e} keep={started ? [...locked, "status", "starts", "ends", "outcome", "sample_so_far"] : ["status"]} />
    </div>}
  </Sheet>;
}

function New({ job, onClose, brief0, campaign, design }: { job: ReturnType<typeof useJob>; onClose: () => void; brief0: string; campaign: string | null; design: (brief: string, campaign: string | null) => unknown }) {
  const [brief, setBrief] = useDraft("experiment"), camp = useList("campaign").data?.find((c) => c.id === campaign);
  useEffect(() => { if (brief0) setBrief(brief0); }, [brief0]);
  const mine = async () => { try { const e = await add("experiment", { name: "New experiment", problem: brief, campaign_id: campaign, origin: "you" }); setBrief(""); go(`/experiments/${e.id}`, true); } catch (x) { say(x); } };
  return <Sheet title="New experiment" onClose={onClose} foot={<><AIButton kind="main" disabled={job.running} onClick={() => design(brief, campaign)}>Design it with AI</AIButton><Button onClick={mine}>Write it myself</Button></>}>
    <div className="stack loose">{job.error && <Working job={job} />}{camp && <p>For the campaign “{camp.name}”.</p>}<Field label="What do you want to find out?" hint="Optional. With nothing here, the AI picks what would teach you the most right now."><textarea className="input" rows={5} value={brief} placeholder="Do people care more about when they moved, or when they last changed the sheets?" onChange={(x) => setBrief(x.target.value)} /></Field>
      <p className="soft">With so few people using Sinced, tests on posts, the App Store page and conversations teach more than tests inside the app. The AI knows this and will say what the numbers can’t show.</p></div></Sheet>;
}

// ── What single posts seemed to say ──
const HELD = { yes: ["It held", "var(--green)"], no: ["It didn’t hold", "var(--red)"], unclear: ["Can’t tell", "var(--amber)"] } as const;
function Posts({ posts }: { posts: Rec<"content">[] }) {
  return <section aria-labelledby="ex-p"><h2 id="ex-p">From single posts</h2><p className="soft" style={{ maxWidth: "70ch" }}>These are not proof. One post can do well or badly for a hundred reasons. When a few say the same thing, test it properly.</p>
    <ol className="ex-learn ex-posts">{posts.map((c) => <li key={c.id}>{c.next_time.trim() && <blockquote>{c.next_time}</blockquote>}{c.hypothesis.trim() && <p><span className="soft">The bet:</span> {c.hypothesis}</p>}
      <div className="row wrap">{c.held && <span className="chip"><i className="dot" style={{ background: HELD[c.held][1] }} />{HELD[c.held][0]}</span>}<span className="chip">One post</span><Link to={`/content/${c.id}`}>{c.title}</Link><span className="soft small">{PLATFORMS[c.platform]}{c.published_on && `, ${short(c.published_on)}`}</span><Button sm kind="plain" onClick={() => go(`/experiments?${new URLSearchParams({ new: "1", brief: `One post, “${c.title}”, suggested something worth testing.\n${c.hypothesis ? `The bet: ${c.hypothesis}\n` : ""}${c.held ? `Verdict: ${HELD[c.held][0].toLowerCase()}\n` : ""}${c.next_time ? `Next time: ${c.next_time}` : ""}`.trim() })}`)}>Test it properly</Button></div></li>)}</ol></section>;
}

// ── The page ──
const Row = ({ e, children, lead }: { e: E; children?: ReactNode; lead: ReactNode }) => <li className="ex-row"><div className="ex-lead">{lead}</div><div className="grow"><h3><Link className="st-link" to={`/experiments/${e.id}`}>{e.name}</Link></h3>{children}</div></li>;
const PLAN = ["running", "backlog", "done"] as const;
export default function Experiments() {
  const { data, error, reload } = useList("experiment"), content = useList("content").data, { parts, query } = useRoute(), id = parts[1], [, setBrief] = useDraft("experiment"), [sent, setSent] = useDraft("experiment.sent"), [forCamp, setForCamp] = useDraft("experiment.campaign");
  const view = query.get("view") === "learnings" ? "learnings" : "all", home = view === "all" ? "/experiments" : "/experiments?view=learnings";
  const job = useJob("experiment", async (o) => {
    if (forCamp) await edit("experiment", o.ids[0], { campaign_id: forCamp }).catch(say);
    setForCamp(""); if (localStorage.getItem("growth.draft.experiment") === sent) setBrief(""); const to = `/experiments/${o.ids[0]}`;
    if (location.pathname === "/experiments" && !location.search.includes("new=")) go(to); else toast("Your new experiment is ready", { label: "Open", do: () => go(to) });
  });
  if (error && !data) return <Problem retry={reload}>{error}</Problem>;
  if (!data) return <Bones n={4} h={120} />;
  // The brief stays a draft until the experiment exists, so a failed start or a failed run loses nothing
  const design = async (brief: string, campaign: string | null) => { setBrief(brief); setSent(brief); setForCamp(campaign ?? ""); go(await job.start("experiment", { brief: brief.slice(0, 4000) }) ? "/experiments" : "/experiments?new=1"); };
  const [running, backlog, ended] = PLAN.map((s) => data.filter((e) => (s === "done" ? e.status === "done" || e.status === "stopped" : e.status === s)));
  const queue = [...backlog!].sort((a, b) => ice(b) - ice(a) || a.created_at.localeCompare(b.created_at)), past = [...ended!].sort((a, b) => (b.ends ?? b.updated_at).localeCompare(a.ends ?? a.updated_at)), rec = data.find((e) => e.id === id), learned = past.filter((e) => e.learnings.trim());
  const on = (c: Rec<"content">) => c.published_on ?? c.updated_at.slice(0, 10), posts = (content ?? []).filter((c) => c.held || c.next_time.trim()).sort((a, b) => on(b).localeCompare(on(a))), lessons = learned.length + posts.length;
  return <div className="ex">
    <Head title="Experiments" actions={<Button kind="main" onClick={() => go("/experiments?new=1")}><Plus aria-hidden />New experiment</Button>}>A guess, one number to watch, and a rule for what it means, written before you look.</Head>
    <div style={{ marginBottom: 28 }}><Segmented label="View" value={view} onChange={(v) => go(v === "all" ? "/experiments" : "/experiments?view=learnings")} options={[["all", "Experiments"], ["learnings", `What we’ve learned${lessons ? ` ${lessons}` : ""}`]]} /></div>
    <div className="stack ex-page"><Working job={job} label="Designing" />
      {view === "learnings" ? <>{learned.length ? <section aria-labelledby="ex-l"><h2 id="ex-l">From experiments</h2><ol className="ex-learn">{learned.map((e) => <li key={e.id}><blockquote>{e.learnings}</blockquote><div className="row wrap"><Verdict e={e} /><Kind e={e} /><Link to={`/experiments/${e.id}`}>{e.name}</Link>{e.ends && <span className="soft small">{short(e.ends)}</span>}</div></li>)}</ol></section> : !posts.length && <Empty title="Nothing learned yet" action={<Button onClick={() => go("/experiments")}>See the experiments</Button>}>When you finish an experiment, the sentence you write about it is kept here. A no is worth as much as a yes. What you’d do differently after a post shows up here too.</Empty>}
        {posts.length > 0 && <Posts posts={posts} />}
        {past.length > learned.length && <p className="notice">{plural(past.length - learned.length, "experiment")} ended without a learning written down.</p>}</>
      : <>
        <section aria-labelledby="ex-r"><h2 id="ex-r">Running</h2>{running!.length ? <div className="ex-now">{running!.map((e) => <article key={e.id} className={trying(e) ? "loose" : ""}><div className="stack tight"><h3><Link className="st-link" to={`/experiments/${e.id}`}>{e.name}</Link></h3>{e.metric && <p>{e.metric}</p>}<Kind e={e} /></div><Sample e={e} big /><div className="row wrap"><Counting e={e} /><Link className="btn" to={`/experiments/${e.id}`}>Open</Link></div></article>)}</div>
          : <p className="soft ex-none">Nothing is running.{queue[0] && <> The strongest one waiting is <Link to={`/experiments/${queue[0].id}`}>{queue[0].name}</Link>.</>}</p>}</section>
        <section aria-labelledby="ex-b"><h2 id="ex-b">Backlog</h2><p className="soft">Ranked by impact × confidence × ease, each from 1 to 5.</p>{queue.length ? <ol>{queue.map((e) => { const gaps = missing(e); return <Row key={e.id} e={e} lead={<><b className="num">{ice(e)}</b><span className="small soft num">{e.impact} × {e.confidence} × {e.ease}</span></>}>
          <p className="ex-two">{e.hypothesis || e.problem || <span className="soft">No hypothesis yet</span>}</p><p className="small soft">{gaps.length ? `Needs ${listed(gaps)}` : <span className="ex-ok"><Tick aria-hidden />Ready to start</span>}{e.starts && ` · planned for ${e.starts >= today() ? relative(e.starts).replace(/^(In|To)/, (x) => x.toLowerCase()) : withDay(e.starts)}`}</p></Row>; })}</ol> : <p className="soft ex-none">The backlog is empty.</p>}</section>
        <section aria-labelledby="ex-f"><h2 id="ex-f">Finished</h2>{past.length ? <ol>{past.map((e) => <Row key={e.id} e={e} lead={<Verdict e={e} />}><p className="ex-two">{e.learnings || e.result || <span className="soft">Nothing written down</span>}</p><p className="row wrap small soft">{e.ends && <>Ended {short(e.ends)}</>}<Kind e={e} /></p></Row>)}</ol> : <p className="soft ex-none">None yet. The first one teaches you how long they really take.</p>}</section>
      </>}</div>
    {query.has("new") && <New job={job} design={design} brief0={query.get("brief") ?? ""} campaign={query.get("campaign")} onClose={() => go("/experiments")} />}
    {id && (rec ? <Open key={id} e={rec} busy={job.running} design={design} onClose={() => go(home)} /> : <Gone what="experiment" onClose={() => go(home)} />)}
  </div>;
}
