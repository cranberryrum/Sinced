// Strategy: what we believe, who it's for, and what we chose not to do. Each kind gets the form that suits it.
// Campaigns and Experiments borrow History, Refine, Prose, Lines, Rate and useDraft from here.
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, FlaskConical, History as Clock, Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EVIDENCE, STRATEGY_KINDS, type Rec, type StrategyKind, type TypeName } from "../../../shared/schema.ts";
import { add, api, drop, edit, say, undoRewrite, useGet, useJob, useList, type Rewrite } from "../api.ts";
import { plural, short } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Empty, EvidenceTag, Field, hasWords, Head, Md, Problem, Segmented, Select, Sheet, TextField, toast, Working } from "../ui.tsx";
import "./strategy.css";

// ── Shared by the three planning pages ──
/** Text that survives a reload until it's used */
export function useDraft(name: string): [string, (v: string) => void] {
  const k = "growth.draft." + name, [v, set] = useState(() => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } });
  return [v, (x) => { set(x); try { if (x) localStorage.setItem(k, x); else localStorage.removeItem(k); } catch {} }];
}
const NAMES: Record<string, string> = { source_url: "Source link", decision_rule: "Decision rule", sample_needed: "Sample needed", sample_so_far: "Sample so far", next_action: "Next action", success_metrics: "Success metrics", experiment_plan: "Experiment plan", campaign_id: "Campaign", starts: "Start date", ends: "End date" };
const label = (k: string) => NAMES[k] ?? k[0]!.toUpperCase() + k.slice(1);
const plain = (v: unknown): string => Array.isArray(v) ? v.map((x) => (typeof x === "object" && x ? `${(x as any).label}: ${(x as any).value}` : String(x))).join("\n") : v === null || v === "" || v === undefined ? "Empty" : String(v);
const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
type Planned = "strategy" | "campaign" | "experiment";
type Rev = { n: number; at: string; why: string; data: Record<string, unknown> };

/** Earlier versions. Going back is itself undoable. `keep` fields stay as they are now */
export function History<T extends Planned>({ type, rec, keep = [] }: { type: T; rec: Rec<T>; keep?: string[] }) {
  const [open, setOpen] = useState(false), [all, setAll] = useState(false), { data, error, reload } = useGet<Rev[]>(open ? `/r/${type}/${rec.id}/revisions` : null);
  const seen = useRef(rec.updated_at);
  useEffect(() => { if (open && seen.current !== rec.updated_at) { seen.current = rec.updated_at; reload(); } }, [open, rec.updated_at]);
  const now = rec as Record<string, unknown>;
  const restore = async (data: Record<string, unknown>) => {
    const next = Object.fromEntries(Object.entries(data).filter(([k]) => !keep.includes(k))), before = Object.fromEntries(Object.keys(next).map((k) => [k, now[k]]));
    try { await edit(type, rec.id, next as Partial<Rec<T>>); toast("Went back to that version", { label: "Undo", do: () => void edit(type, rec.id, before as Partial<Rec<T>>).catch(say) }); } catch (e) { say(e); }
  };
  return <section className="st-history">
    <Button sm kind="plain" aria-expanded={open} onClick={() => setOpen(!open)}><Clock aria-hidden />Earlier versions</Button>
    {open && (error ? <Problem retry={reload}>{error}</Problem> : !data ? <Bones n={2} h={44} /> : !data.length ? <p className="soft">Nothing has changed since this was made.</p> : <ol>
      {data.slice(0, all ? undefined : 6).map((r, i) => {
        const after = i ? data[i - 1]!.data : now, changed = Object.keys(r.data).filter((k) => JSON.stringify(r.data[k]) !== JSON.stringify(after[k]));
        return <li key={r.n}><details><summary><span className="num soft">{when(r.at)}</span><span className="grow">Before {changed.length ? `${changed.slice(0, 3).map((k) => label(k).toLowerCase()).join(", ")}${changed.length > 3 ? ` and ${changed.length - 3} more` : ""} changed` : "a change"}</span></summary>
          {r.why && <p className="soft">{r.why === "Went back to an earlier version" ? r.why : `You asked: ${r.why}`}</p>}
          {changed.filter((k) => !keep.includes(k)).map((k) => <div key={k}><b className="small">{label(k)}</b><p className="pre soft">{plain(r.data[k])}</p></div>)}
          <Button sm onClick={() => restore(r.data)}><Undo2 aria-hidden />Go back to this</Button></details></li>;
      })}</ol>)}
    {open && !all && data && data.length > 6 && <Button sm kind="plain" onClick={() => setAll(true)}>Show all {data.length}</Button>}
  </section>;
}

/** AI rewriting for one record. `lock` fields are put back if the AI touches them */
export function useRefine<T extends Planned>(type: T, rec: Rec<T>, lock: string[] = []) {
  const [text, setText] = useDraft(`refine.${rec.id}`), [out, setOut] = useState<Rewrite | null>(null), asked = useRef(text);
  const job = useJob(`refine:${rec.id}`, async (o: Rewrite) => {
    let note = "";
    try {
      const touched = lock.filter((k) => o.fields?.includes(k)), old = touched.length ? (await api<Rev[]>(`/r/${type}/${rec.id}/revisions`)).find((r) => r.n === o.rev)?.data : null;
      if (old) { await edit(type, rec.id, Object.fromEntries(touched.map((k) => [k, old[k]])) as Partial<Rec<T>>); note = ` But it’s locked, so these were put back: ${touched.map((k) => label(k).toLowerCase()).join(", ")}.`; }
    } catch (e) { say(e); }
    // Something typed since it started stays
    if (asked.current === text || !asked.current) setText("");
    setOut({ ...o, changed: o.rev == null ? "Nothing changed. Try asking another way." : (o.changed || "Rewritten.") + note });
  });
  return { job, text, setText, changed: out?.changed ?? null, dismiss: () => setOut(null),
    start: () => { setOut(null); asked.current = text; void job.start("refine", { type, id: rec.id, instruction: text.trim() }); },
    back: out?.rev != null ? async () => { try { await undoRewrite(type, rec.id, out); setOut(null); } catch (e) { say(e); } } : null };
}
export function Refine({ r, placeholder }: { r: ReturnType<typeof useRefine>; placeholder: string }) {
  return <section className="st-refine stack">
    {r.changed && <div className="notice" role="status"><div className="grow">{r.changed}</div>{r.back && <Button sm onClick={r.back}><Undo2 aria-hidden />Undo</Button>}<Button sm icon kind="plain" aria-label="Dismiss" onClick={r.dismiss}><X /></Button></div>}
    <Working job={r.job} label="Rewriting" />
    {!r.job.running && <form className="st-ask" onSubmit={(e) => { e.preventDefault(); if (r.text.trim()) r.start(); }}><textarea className="input" rows={1} aria-label="Ask for a change" placeholder={placeholder} value={r.text} onChange={(e) => r.setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && r.text.trim()) { e.preventDefault(); r.start(); } }} /><AIButton type="submit" disabled={!r.text.trim()}>Rewrite</AIButton></form>}
  </section>;
}
/** Md for text people type: each line stands alone, and days_backdated isn't italics */
export const Rich = ({ children }: { children: string }) => <Md>{children.split(/(https?:\/\/\S+|`[^`]*`)/).map((p, i) => (i % 2 ? p : p.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/gi, "`$&`"))).join("").replace(/([^\n])\n(?!\n|\s*(?:[-*]|\d+[.)]) )/g, "$1\n\n")}</Md>;
/** Long text that reads as a page until you edit it, and again once your words are saved */
export function Prose({ label, value, onSave, placeholder = "Add this", show = (s) => s, keep }: { label: string; value: string; onSave: (v: string) => unknown; placeholder?: string; show?: (s: string) => string; /** As for TextField */ keep?: string }) {
  const [open, set] = useState(() => hasWords(keep)), box = useRef<HTMLDivElement>(null), asked = useRef(false);
  useEffect(() => { const t = open && asked.current && box.current?.querySelector("textarea"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, [open]);
  if (open) return <div ref={box}><TextField multiline label={label} value={value} onSave={onSave} keep={keep} onRest={() => set(false)} hint="**Two stars** make text bold. A line starting with a dash makes a list." /></div>;
  return <div className="field st-prose"><span>{label}</span><div>{value.trim() ? <Rich>{show(value)}</Rich> : <p className="soft">{placeholder}</p>}<Button sm kind="plain" aria-label={`Edit ${label.toLowerCase()}`} onClick={() => { asked.current = true; set(true); }}><Pencil aria-hidden />{value.trim() ? "Edit" : "Write"}</Button></div></div>;
}
/** A list of short texts */
export function Lines({ label, items, onSave, addLabel, keep }: { /** As for TextField */ keep?: string; label: string; items: string[]; onSave: (v: string[]) => unknown; addLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  return <div className="field st-lines" role="group" aria-label={label}><span>{label}</span><div ref={box}>
    {items.map((v, i) => <div className="st-line" key={i}><TextField multiline keep={keep && `${keep}/${i}`} label={`${label}, ${i + 1}`} value={v} onSave={(x) => i < items.length && onSave(items.map((y, j) => (j === i ? x : y)))} /><Button sm icon kind="plain" aria-label={`Remove line ${i + 1}`} onClick={() => { onSave(items.filter((_, j) => j !== i)); toast("Removed", { label: "Undo", do: () => void onSave(items) }); }}><X /></Button></div>)}
    <Button sm kind="plain" onClick={() => { onSave([...items, ""]); requestAnimationFrame(() => [...(box.current?.querySelectorAll("textarea") ?? [])].at(-1)?.focus()); }}><Plus aria-hidden />{addLabel}</Button></div></div>;
}
/** Pick 1 to 5 */
export const Rate = ({ label, value, onChange, hint }: { label: string; value: number; onChange: (n: number) => void; hint?: string }) => <div className="st-rate" role="group" aria-label={`${label}, ${value} of 5`}><div className="grow"><b>{label}</b>{hint && <p className="small soft">{hint}</p>}</div><div>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={n === value} aria-label={`${label} ${n}`} className={n <= value ? "on" : ""} onClick={() => onChange(n)}>{n}</button>)}</div></div>;
export const DateField = ({ label, value, onSave }: { label: string; value: string | null; onSave: (v: string | null) => unknown }) => <TextField type="date" label={label} value={value ?? ""} onSave={(v) => onSave(v || null)} />;
export const Gone = ({ what, onClose }: { what: string; onClose: () => void }) => <Sheet title="Not here" onClose={onClose}><Empty title={`This ${what} is gone`} action={<Button onClick={onClose}>Back to the list</Button>}>It may have been deleted.</Empty></Sheet>;
/** Copies a record without what belongs to the original */
export const copyOf = <T extends TypeName>(r: Rec<T>) => { const { id, created_at, updated_at, ...rest } = r as Rec<T> & Record<string, unknown>; return rest; };

// ── Strategy ──
type S = Rec<"strategy">;
const KINDS = Object.keys(STRATEGY_KINDS) as StrategyKind[];
const ABOUT: Record<StrategyKind, { one: string; what: string; ask: string }> = {
  positioning: { one: "position", what: "The one idea we want in people’s heads when they think of Sinced. Only one can be in use.", ask: "An angle to argue for. For example: what if we were the anniversary app?" },
  segment: { one: "audience", what: "Who we talk to, in order. Choosing who comes first means choosing who waits.", ask: "A group you keep noticing, and where you saw them" },
  pillar: { one: "message", what: "The few things we say again and again, in different ways, until someone could repeat them.", ask: "Something true about Sinced we aren’t saying yet" },
  channel: { one: "channel", what: "Where strangers might meet us. Each one is a habit to keep, so most of them wait.", ask: "A place to weigh up. For example: a newsletter for designers" },
  competitor: { one: "competitor", what: "What people could pick instead of us, and what each one teaches.", ask: "An app’s name, and anything you already know. The AI can’t browse, so check what it writes" },
  hypothesis: { one: "hypothesis", what: "Things we believe but haven’t shown to be true. An experiment turns a guess into something we know.", ask: "A hunch, in your own words" },
  decision: { one: "decision", what: "Choices already made, with the reason, so we don’t argue about them every week.", ask: "What you’re deciding between" },
};
const an = (w: string) => `${/^[aeiou]/.test(w) ? "an" : "a"} ${w}`;
const PRIORITY = [["first", "First"], ["next", "Next"], ["later", "Later"], ["avoid", "Never"]] as const;
const RANK = { first: 0, next: 1, later: 2, avoid: 3 } as const;
const sort = (xs: S[]) => [...xs].sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.order - b.order || a.created_at.localeCompare(b.created_at));
const fact = (s: S, l: string) => s.facts.find((f) => f.label === l)?.value;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const save = (id: string, d: Partial<S>) => edit("strategy", id, d).catch(say);
const open = (s: S) => `/strategy/${s.id}?kind=${s.kind}`;

/** How sure we are, and where to check. Goes beside every entry */
const Trust = ({ s }: { s: S }) => <span className="st-trust"><EvidenceTag level={s.evidence} />{s.source_url ? <a href={s.source_url} target="_blank" rel="noreferrer">{host(s.source_url)}<ExternalLink aria-hidden /></a> : <span className="soft small">No source</span>}{s.origin === "ai" && <span className="soft small">Written by AI</span>}</span>;
const Title = ({ s }: { s: S }) => <Link className="st-link" to={open(s)}>{s.title}</Link>;
const Bar = ({ v, name }: { v: number | undefined; name: string }) => <span className="st-bar" role="img" aria-label={v ? `${name} ${v} of 5` : `${name} not scored`}><b className="num">{v ?? "–"}</b><span>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={v && n <= v ? "on" : ""} />)}</span></span>;

function Positioning({ xs }: { xs: S[] }) {
  const [one, ...rest] = xs;
  if (!one) return null;
  const choose = async (s: S) => { const old = xs.filter((x) => x.priority === "first" || x.id === s.id).map((x) => [x.id, x.priority] as const);
    await Promise.all([save(s.id, { priority: "first" }), ...xs.filter((x) => x.id !== s.id && x.priority === "first").map((x) => save(x.id, { priority: "later" }))]);
    toast(`“${s.title}” is the position now`, { label: "Undo", do: () => old.forEach(([id, priority]) => void save(id, { priority })) }); };
  return <>
    <section className="st-pos"><span>{one.priority === "first" ? "What we want to be known for" : "Nothing chosen yet. The strongest so far"}</span><h2><Link to={open(one)}>{one.title}</Link></h2><p>{one.summary}</p><Trust s={one} /></section>
    {one.body && <div className="st-args"><Rich>{one.body}</Rich></div>}
    {rest.length > 0 && <section className="stack loose"><h2>Not the headline</h2><div className="st-alts">{rest.map((s) => <article key={s.id}><h3><Title s={s} /></h3><p>{s.summary}</p>{s.body && <div className="soft"><Rich>{s.body}</Rich></div>}<div className="row wrap"><Trust s={s} /><Button sm onClick={() => choose(s)}>Use this one instead</Button></div></article>)}</div></section>}
  </>;
}
const Audience = ({ xs }: { xs: S[] }) => <div className="st-aud">{PRIORITY.map(([p, name]) => { const g = xs.filter((s) => s.priority === p); return g.length > 0 && <section key={p} className={p}><h2>{name}</h2><div>{g.map((s) => <article key={s.id}>
  <h3><Title s={s} /></h3><p>{s.summary}</p>
  {p !== "avoid" && s.facts.length > 0 && <dl>{(p === "first" ? s.facts : s.facts.slice(0, 1)).map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
  <footer>{p !== "avoid" && s.scores.map((x) => <span className="st-score" key={x.label}><span className="soft small">{x.label}</span><Bar v={x.value} name={x.label} /></span>)}<Trust s={s} /></footer>
</article>)}</div></section>; })}</div>;
const Pillars = ({ xs }: { xs: S[] }) => <ol className="st-pillars">{xs.map((s, i) => <li key={s.id}><span className="num" aria-hidden>{i + 1}</span><div><h2><Title s={s} /></h2><p>{s.summary}</p><Trust s={s} /></div></li>)}</ol>;

/** Effort counts against a channel, so it's turned round in the total */
const total = (s: S) => s.scores.reduce((n, x) => n + (x.label === "Effort" ? 6 - x.value : x.value), 0);
function Channels({ xs }: { xs: S[] }) {
  const cols = useMemo(() => [...new Set(xs.flatMap((s) => s.scores.map((x) => x.label)))], [xs]), [by, setBy] = useState("order");
  const val = (s: S, c: string) => s.scores.find((x) => x.label === c)?.value, rows = by === "order" ? xs : [...xs].sort((a, b) => by === "Total" ? total(b) - total(a) : by === "Effort" ? (val(a, by) ?? 9) - (val(b, by) ?? 9) : (val(b, by) ?? 0) - (val(a, by) ?? 0));
  const head = (c: string, t: ReactNode, cls = "") => <th key={c} className={cls} scope="col" aria-sort={by === c ? (c === "Effort" ? "ascending" : "descending") : undefined}><button onClick={() => setBy(by === c ? "order" : c)}>{t}{by === c && <ArrowDown aria-hidden />}</button></th>;
  return <section className="stack"><div className="card st-matrix"><table><caption className="vh">Channels scored 1 to 5</caption>
    <thead><tr><th scope="col">Channel</th>{cols.map((c) => head(c, c, "n"))}{head("Total", "Total", "n total")}<th scope="col" className="wide">How often</th><th scope="col" className="wide">Evidence</th></tr></thead>
    {(by === "order" ? PRIORITY : [["all", ""]] as const).map(([p, name]) => { const g = by === "order" ? rows.filter((s) => s.priority === p) : rows; return g.length > 0 && <tbody key={p}>{name && <tr className="g"><th colSpan={cols.length + 4} scope="colgroup">{name}</th></tr>}
      {g.map((s) => <tr key={s.id} className={s.priority}><th scope="row"><Title s={s} /><p>{s.summary}</p><div className="narrow"><Trust s={s} /></div></th>{cols.map((c) => <td key={c} className="n"><Bar v={val(s, c)} name={c} /></td>)}<td className="n total num"><b>{s.scores.length ? total(s) : "–"}</b></td><td className="wide">{fact(s, "Rhythm") ?? <span className="soft">Not set</span>}</td><td className="wide"><Trust s={s} /></td></tr>)}</tbody>; })}
  </table></div><p className="soft small">Scores are our own judgement. 5 is best, except effort, where 5 is the most work, so the total counts it backwards. Tap a heading to sort by it.</p></section>;
}
function Competitors({ xs }: { xs: S[] }) {
  const cols = useMemo(() => [...new Set(xs.flatMap((s) => s.facts.map((f) => f.label)))].filter((l) => l !== "Type").slice(0, 5), [xs]);
  const types = [...new Set(xs.map((s) => fact(s, "Type")).filter((t): t is string => !!t))], [type, setType] = useState("all"), rows = xs.filter((s) => type === "all" || fact(s, "Type") === type);
  const lesson = (s: S) => /\*\*What we learn\.\*\*\s*([^\n]+)/.exec(s.body)?.[1];
  return <section className="stack">{types.length > 1 && <div><Segmented label="Kind of app" value={type} onChange={setType} options={[["all", `All ${xs.length}`], ...types.map((t) => [t, t[0]!.toUpperCase() + t.slice(1)] as const)]} /></div>}
    <div className="card st-comp"><table><caption className="vh">Competitors compared</caption><thead><tr><th scope="col">App</th><th scope="col">What it teaches us</th>{cols.map((c) => <th key={c} scope="col">{c}</th>)}<th scope="col">Evidence</th></tr></thead>
      <tbody>{rows.map((s) => <tr key={s.id}><th scope="row"><Title s={s} /><p>{s.summary}</p></th><td data-l="What it teaches us" className="lesson">{lesson(s) ?? <span className="soft">Not written yet</span>}</td>{cols.map((c) => { const v = fact(s, c); return <td key={c} data-l={c} className={!v || /^not found$/i.test(v) ? "none" : ""}>{!v || /^not found$/i.test(v) ? "Not found" : v.replace(/\s*\[hypothesis\]/i, ", our guess")}</td>; })}<td data-l="Evidence"><Trust s={s} /></td></tr>)}</tbody></table></div></section>;
}
const Hypotheses = ({ xs }: { xs: S[] }) => <div className="st-hyp">{xs.map((s) => <article key={s.id}><div><EvidenceTag level={s.evidence} /></div><div><h3><Title s={s} /></h3><p>{s.summary}</p>{s.body && <div className="soft"><Rich>{s.body}</Rich></div>}<div className="row wrap">{s.source_url ? <a className="small" href={s.source_url} target="_blank" rel="noreferrer">{host(s.source_url)}</a> : <span className="soft small">No source</span>}<Link className="btn sm" to={`/experiments?new=1&brief=${encodeURIComponent(`Test this belief: ${s.title}. ${s.summary}`)}`}><FlaskConical aria-hidden />Design a test</Link></div></div></article>)}</div>;
const Decisions = ({ xs }: { xs: S[] }) => <ol className="st-dec">{xs.map((s) => <li key={s.id}><time className="soft small" dateTime={s.created_at}>{short(s.created_at.slice(0, 10))}</time><div><h3><Title s={s} /></h3><p>{s.summary}</p>{s.body && <div className="soft"><Rich>{s.body}</Rich></div>}</div><Trust s={s} /></li>)}</ol>;
const VIEW: Record<StrategyKind, (p: { xs: S[] }) => ReactNode> = { positioning: Positioning, segment: Audience, pillar: Pillars, channel: Channels, competitor: Competitors, hypothesis: Hypotheses, decision: Decisions };

function Reorder({ xs }: { xs: S[] }) {
  const move = (s: S, by: -1 | 1, b: HTMLElement) => {
    const g = xs.filter((x) => x.priority === s.priority), i = g.indexOf(s), j = i + by;
    [g[i], g[j]] = [g[j]!, g[i]!];
    g.forEach((x, n) => x.order !== n && void save(x.id, { order: n }));
    requestAnimationFrame(() => { b.focus(); if ((b as HTMLButtonElement).disabled) (b.parentElement!.querySelector("button:not(:disabled)") as HTMLElement | null)?.focus(); });
  };
  return <div className="card st-order">{PRIORITY.map(([p, name]) => { const g = xs.filter((s) => s.priority === p); return g.length > 0 && <section key={p}><h3 className="soft">{name}</h3>{g.map((s, i) => <div className="row" key={s.id}><b className="grow">{s.title}</b><Select hideLabel label={`Priority of ${s.title}`} value={s.priority} options={PRIORITY} onChange={(priority) => save(s.id, { priority })} />
    <Button icon kind="plain" aria-label={`Move ${s.title} up`} disabled={!i} onClick={(e) => move(s, -1, e.currentTarget)}><ArrowUp /></Button><Button icon kind="plain" aria-label={`Move ${s.title} down`} disabled={i === g.length - 1} onClick={(e) => move(s, 1, e.currentTarget)}><ArrowDown /></Button></div>)}</section>; })}</div>;
}

function Entry({ s, onClose }: { s: S; onClose: () => void }) {
  const r = useRefine("strategy", s), set = (d: Partial<S>) => save(s.id, d), k = `strategy/${s.id}`;
  const link = (v: string) => { const u = v.trim(); if (!u || /^https?:\/\//.test(u)) return set({ source_url: u }); if (/^[\w-]+(\.[\w-]+)+/.test(u)) return set({ source_url: "https://" + u }); toast("That doesn’t look like a link. It should start with https://"); };
  return <Sheet title={STRATEGY_KINDS[s.kind]} onClose={onClose} foot={<><Button sm kind="plain" className="danger" onClick={() => { onClose(); void drop("strategy", s.id, `Deleted “${s.title}”`); }}><Trash2 aria-hidden />Delete</Button><span className="grow" /><span className="soft small st-saved">Changes save by themselves</span></>}>
    <div className="stack loose">
      <div className="st-doc stack" inert={r.job.running}>
        <TextField multiline keep={`${k}/title`} label="Title" value={s.title} onSave={(v) => (v.trim() ? set({ title: v.trim() }) : toast("It needs a title, so the old one stays."))} />
        <TextField multiline keep={`${k}/summary`} label="In short" value={s.summary} onSave={(summary) => set({ summary })} placeholder="Two sentences at most" />
      </div>
      <Refine r={r} placeholder="Ask for a change, like “make the case against it stronger”" />
      <div className="stack loose" inert={r.job.running}>
        <div className="st-pair"><div className="field"><span>Order</span><Segmented label="Priority" value={s.priority} options={PRIORITY} onChange={(priority) => set({ priority })} /></div>
          <div className="field"><span>How sure are we?</span><Segmented label="Evidence" value={s.evidence} options={(Object.keys(EVIDENCE) as S["evidence"][]).map((k) => [k, EVIDENCE[k]] as const)} onChange={(evidence) => set({ evidence })} /></div></div>
        <div className="stack tight"><TextField type="url" keep={`${k}/source_url`} label="Where it comes from" value={s.source_url} onSave={link} placeholder="https://" />{s.source_url ? <a className="small" href={s.source_url} target="_blank" rel="noreferrer">Open {host(s.source_url)}</a> : s.evidence !== "hypothesis" && <p className="small" style={{ color: "var(--amber)" }}>Marked {EVIDENCE[s.evidence].toLowerCase()}, but there’s no link to check.</p>}</div>
        <Prose label="The argument" keep={`${k}/body`} value={s.body} onSave={(body) => set({ body })} placeholder="The case for it, the best case against it, and what would prove it wrong." />
        <div className="field"><span>Facts</span>{s.facts.map((f, i) => { const put = (d: Partial<typeof f>) => i < s.facts.length && set({ facts: s.facts.map((x, j) => (j === i ? { ...x, ...d } : x)) }); return <div className="st-fact" key={i}><TextField label="Name" keep={`${k}/facts/${i}/label`} value={f.label} onSave={(label) => put({ label })} /><TextField multiline keep={`${k}/facts/${i}/value`} label={f.label || "Value"} value={f.value} onSave={(value) => put({ value })} /><Button sm icon kind="plain" aria-label={`Remove ${f.label || "fact"}`} onClick={() => { const facts = s.facts; void set({ facts: facts.filter((_, j) => j !== i) }); toast("Removed", { label: "Undo", do: () => void set({ facts }) }); }}><X /></Button></div>; })}
          <div><Button sm onClick={() => set({ facts: [...s.facts, { label: "", value: "" }] })}><Plus aria-hidden />Add a fact</Button></div></div>
        <div className="field"><span>Scores, by our own judgement</span>{s.scores.map((x, i) => <div className="row" key={x.label + i}><div className="grow"><Rate label={x.label} value={x.value} hint={x.label === "Effort" ? "5 is the most work" : undefined} onChange={(value) => set({ scores: s.scores.map((y, j) => (j === i ? { ...y, value } : y)) })} /></div><Button sm icon kind="plain" aria-label={`Remove ${x.label}`} onClick={() => { const scores = s.scores; void set({ scores: scores.filter((_, j) => j !== i) }); toast("Removed", { label: "Undo", do: () => void set({ scores }) }); }}><X /></Button></div>)}<AddScore onAdd={(l) => set({ scores: [...s.scores, { label: l, value: 3 }] })} /></div>
        <Select label="Belongs under" value={s.kind} options={KINDS.map((k) => [k, STRATEGY_KINDS[k]] as const)} onChange={(kind) => void set({ kind }).then(() => go(`/strategy/${s.id}?kind=${kind}`, true))} />
      </div>
      <History type="strategy" rec={s} />
    </div>
  </Sheet>;
}
function AddScore({ onAdd }: { onAdd: (label: string) => void }) {
  const [v, set] = useState("");
  return <form className="row" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); set(""); } }}><input className="input" aria-label="Name of a new score" placeholder="Something to score, like Fit" value={v} onChange={(e) => set(e.target.value)} /><Button type="submit" disabled={!v.trim()}>Add</Button></form>;
}
function New({ kind, job, onClose, n }: { kind: StrategyKind; job: ReturnType<typeof useJob>; onClose: () => void; n: number }) {
  const [k, setK] = useState(kind), [brief, setBrief] = useDraft("strategy"), a = ABOUT[k];
  const mine = async () => { try { const s = await add("strategy", { kind: k, title: `New ${a.one}`, body: brief, order: n, priority: "later" }); setBrief(""); go(open(s), true); } catch (e) { say(e); } };
  return <Sheet title={`Add ${an(a.one)}`} onClose={onClose} foot={<><AIButton kind="main" disabled={job.running} onClick={() => { void job.start("strategy", { kind: k, brief }); go(`/strategy?kind=${k}`); }}>Write it with AI</AIButton><Button onClick={mine}>Write it myself</Button></>}>
    <div className="stack loose"><Select label="What is it?" value={k} options={KINDS.map((x) => [x, STRATEGY_KINDS[x]] as const)} onChange={setK} /><p className="soft">{a.what}</p>
      <Field label="Your thinking so far" hint="Optional. With nothing here, the AI looks for what’s missing."><textarea className="input" rows={5} value={brief} placeholder={a.ask} onChange={(e) => setBrief(e.target.value)} /></Field>
      <p className="soft small">AI writes one entry and marks it as a hypothesis. Nothing you have is changed.</p></div>
  </Sheet>;
}

export default function Strategy() {
  const { data, error, reload } = useList("strategy"), { parts, query } = useRoute(), id = parts[1], [ordering, setOrdering] = useState(false), [, setBrief] = useDraft("strategy");
  const rec = data?.find((s) => s.id === id), q = query.get("kind") as StrategyKind | null, kind: StrategyKind = q && KINDS.includes(q) ? q : rec?.kind ?? "positioning";
  const job = useJob("strategy", (o) => { setBrief(""); const to = `/strategy/${o.ids[0]}`; if (location.pathname === "/strategy" && !location.search.includes("new=")) go(to); else toast("Your new strategy entry is ready", { label: "Open", do: () => go(to) }); });
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { setOrdering(false); const seg = tabs.current?.firstElementChild, on = seg?.querySelector<HTMLElement>("[aria-pressed=true]"); if (seg && on) seg.scrollLeft = on.offsetLeft - seg.clientWidth / 2 + on.offsetWidth / 2; }, [kind, !data]);
  if (error && !data) return <Problem retry={reload}>{error}</Problem>;
  if (!data) return <Bones n={3} h={160} />;
  const xs = sort(data.filter((s) => s.kind === kind)), View = VIEW[kind], home = `/strategy?kind=${kind}`;
  return <div className="st">
    <Head title="Strategy" actions={<><Button aria-pressed={ordering} disabled={xs.length < 2} onClick={() => setOrdering(!ordering)}><ArrowUpDown aria-hidden />{ordering ? "Done" : "Reorder"}</Button><Button kind="main" onClick={() => go(`${home}&new=1`)}><Plus aria-hidden />Add {an(ABOUT[kind].one)}</Button></>}>{ABOUT[kind].what}</Head>
    <div className="st-tabs" ref={tabs}><Segmented label="Part of the strategy" value={kind} onChange={(k) => go(`/strategy?kind=${k}`)} options={KINDS.map((k) => [k, STRATEGY_KINDS[k]] as const)} /></div>
    <div className="stack loose"><Working job={job} label="Writing" />
      {!xs.length ? <Empty title={`No ${ABOUT[kind].one} yet`} action={<Button kind="main" onClick={() => go(`${home}&new=1`)}>Add one</Button>}>{ABOUT[kind].what}</Empty> : ordering ? <Reorder xs={xs} /> : <View xs={xs} />}
      {xs.length > 0 && <p className="soft small">Of {plural(xs.length, "entry", "entries")}, {([["verified", "checked at the source"], ["reported", "somebody else’s word"], ["hypothesis", "our own guess"]] as const).flatMap(([k, t]) => { const n = xs.filter((s) => s.evidence === k).length; return n ? [`${n === xs.length ? "all are" : `${n} ${n === 1 ? "is" : "are"}`} ${t}`] : []; }).join(", ")}.</p>}</div>
    {query.has("new") && <New kind={kind} job={job} n={xs.length} onClose={() => go(home)} />}
    {id && (rec ? <Entry key={id} s={rec} onClose={() => go(home)} /> : <Gone what="entry" onClose={() => go(home)} />)}
  </div>;
}
