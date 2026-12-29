// One piece, open. Used by the Content page and the Calendar.
import { ArrowDown, ArrowUp, CalendarDays, Check as Tick, ClipboardCopy, Copy, History, ImagePlus, Megaphone, Plus, Send, Star, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { lint, type Flag } from "../../../shared/facts.ts";
import { DEFAULT_CHECKLIST, METRICS, PLATFORMS, TERRITORIES, type MetricKey, type MetricRow, type Platform, type Rec, type Source, type Territory } from "../../../shared/schema.ts";
import { add, api, drop, edit, refreshAll, say, useGet, useJob, useList } from "../api.ts";
import { midway, number, plural, relative, short, today, withDay } from "../dates.ts";
import { go, Link } from "../router.tsx";
import { AIButton, Bones, Button, Check, copy, CopyButton, Empty, Field, Problem, Segmented, Select, Sheet, SourceTag, StatusTag, statusLabel, TextField, toast, Working } from "../ui.tsx";
import "./content.css";

export type Piece = Rec<"content">;
type Status = Piece["status"];
type Beat = Piece["beats"][number];
export const STATUSES = ["idea", "draft", "approved", "published", "parked"] as const satisfies readonly Status[];
export const pairs = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][];

/** The words people see come first; the working title only stands in for them */
export const words = (c: Piece) => c.hook.trim() || c.title;
/** "Reel", not "Instagram Reel": for tight places */
export const brief = (p: Platform) => PLATFORMS[p].replace(/^(Instagram|YouTube|Static) /, "").replace(/^./, (x) => x.toUpperCase());
/** relative(), inside a sentence: "tomorrow", but still "on 13 Jan" */
export { midway };
/** The day a piece sits on: when it went out, or when it's meant to */
export const dayOf = (c: Piece) => (c.status === "published" ? c.published_on ?? c.scheduled_for : c.scheduled_for);
export const withQuery = (q: URLSearchParams, change: Record<string, string | null> = {}) => {
  const n = new URLSearchParams(q);
  for (const [k, v] of Object.entries(change)) if (v) n.set(k, v); else n.delete(k);
  return n.size ? `?${n}` : "";
};

// ── Moving on the calendar, always with a way back ──
export async function place(c: Piece, day: string | null) {
  const was = c.scheduled_for;
  if (was === day) return;
  try { await edit("content", c.id, { scheduled_for: day }); toast(day ? `On the calendar for ${withDay(day)}` : "Taken off the calendar", { label: "Undo", do: () => void edit("content", c.id, { scheduled_for: was }).catch(say) }); } catch (e) { say(e); }
}

// ── Numbers for one piece are running totals, so the newest reading counts ──
const TRUST: Source[] = ["connected", "import", "manual"];
const newest = (rows: MetricRow[]) => {
  const out = new Map<string, MetricRow>();
  for (const r of rows) {
    if (!TRUST.includes(r.source)) continue;
    const k = `${r.content_id}|${r.key}`, old = out.get(k);
    if (!old || r.on > old.on || (r.on === old.on && TRUST.indexOf(r.source) < TRUST.indexOf(old.source))) out.set(k, r);
  }
  return out;
};
/** Views for each published piece, or accounts reached where views weren't noted */
export function useViews() {
  const views = useGet<MetricRow[]>("/metrics?key=views").data, reach = useGet<MetricRow[]>("/metrics?key=reach").data;
  return useMemo(() => { const m = newest([...(views ?? []), ...(reach ?? [])]); return (id: string) => m.get(`${id}|views`) ?? m.get(`${id}|reach`); }, [views, reach]);
}
export const Views = ({ row }: { row: MetricRow }) => <span className="c-views"><b className="num">{number(row.value)}</b> {METRICS[row.key].label.toLowerCase()} <SourceTag source={row.source} /></span>;

/** Fires once the date is whole, not on every key press */
export function DateField({ label, value, onSave, hint, id }: { label: string; value: string | null; onSave: (v: string | null) => unknown; hint?: ReactNode; id?: string }) {
  const [v, set] = useState(value ?? ""), dirty = useRef(false);
  useEffect(() => { if (!dirty.current) set(value ?? ""); }, [value]);
  const whole = /^20\d\d-\d\d-\d\d$/.test(v);
  const flush = () => { if (!dirty.current) return; dirty.current = false; if (whole || !v) onSave(v || null); else set(value ?? ""); };
  useEffect(() => { if (!dirty.current || !whole) return; const t = setTimeout(flush, 700); return () => clearTimeout(t); }, [v]);
  return <Field label={label} hint={hint}><input id={id} className="input" type="date" value={v} onChange={(e) => { dirty.current = true; set(e.target.value); }} onBlur={flush} /></Field>;
}

// ── What each format calls its parts ──
const VIDEO: Platform[] = ["reel", "tiktok", "short"];
const partsOf = (p: Platform) => VIDEO.includes(p) ? { one: "shot", many: "Shots", say: "Words on screen or spoken", show: "What we see", label: "Time" }
  : p === "carousel" ? { one: "slide", many: "Slides", say: "Words on the slide", show: "Picture", label: "Name" }
  : p === "story" ? { one: "frame", many: "Frames", say: "Words on the frame", show: "Picture or sticker", label: "Name" }
  : p === "post" ? { one: "picture", many: "The picture", say: "Words on it", show: "What it shows", label: "Name" }
  : p === "threads" ? { one: "post", many: "Posts", say: "The post", show: "Picture, if any", label: "Name" }
  : p === "appstore" ? { one: "version", many: "Versions", say: "The text", show: "Notes", label: "Name" }
  : { one: "paragraph", many: "Paragraphs", say: "The words", show: "Picture, if any", label: "Name" };

const script = (c: Piece) => [
  words(c), ...c.beats.map((b) => [b.label, b.say, b.show && `(${b.show})`].filter(Boolean).join("\n")),
  c.caption && `Caption\n${c.caption}`, c.cta && `Call to action\n${c.cta}`,
].filter(Boolean).join("\n\n");
const flagsIn = (c: Piece) => { const seen = new Set<string>(); return lint([c.hook, ...c.beats.map((b) => b.say), c.caption, c.cta].join("\n")).filter((f) => !seen.has(f.text) && seen.add(f.text)); };
const Flags = ({ flags }: { flags: Flag[] }) => flags.length ? <>{flags.map((f) => <span key={f.text} className={`c-flag ${f.level}`}>{f.text}{f.level === "stop" ? ". Change it before this goes out" : ". Not how Sinced sounds"}</span>)}</> : undefined;
const missing = (c: Piece) => [!c.hook.trim() && "a hook", !c.beats.some((b) => b.say || b.show) && partsOf(c.platform).many.toLowerCase(), !c.caption.trim() && "a caption"].filter(Boolean) as string[];
const TEXT = ["title", "territory", "effort", "concept", "hook", "beats", "caption", "cta", "visual", "production", "distribution", "audience", "hypothesis"] as const satisfies readonly (keyof Piece)[];

/** Saves wait their turn, so a slow answer can't put old words back on screen. Words that didn't save stay in `unsaved`, even through a reload */
function useSaver(id: string) {
  const slot = `growth.unsaved.${id}`, line = useRef<Promise<unknown>>(Promise.resolve());
  const [unsaved, setUnsaved] = useState<Partial<Piece>>(() => { try { return JSON.parse(localStorage.getItem(slot) ?? "{}"); } catch { return {}; } }), left = useRef(unsaved), [state, set] = useState<"" | "saving" | "saved" | "failed">(Object.keys(unsaved).length ? "failed" : "");
  const keep = (p: Partial<Piece>) => { left.current = p; setUnsaved(p); try { if (Object.keys(p).length) localStorage.setItem(slot, JSON.stringify(p)); else localStorage.removeItem(slot); } catch {} };
  const save = (p: Partial<Piece>) => (line.current = line.current.then(async () => {
    const all = { ...left.current, ...p }; set("saving");
    try { await edit("content", id, all); if (Object.keys(left.current).length) keep({}); set("saved"); } catch (e) { keep(all); set("failed"); say(e); }
  }));
  return { save, state, unsaved, settled: () => line.current };
}

// Asks waiting for a copy to open, so the rewrite starts on the copy
const asks = new Map<string, string>();
const QUICK: [string, string][] = [
  ["Shorter hook", "Make the hook shorter and sharper. Under eight words if you can. Change nothing else unless it no longer fits."],
  ["Funnier", "Make it funnier, dry and observational, without making fun of anyone. Keep the idea."],
  ["Less like an advert", "Make it sound like a person noticed something, not like an advert. Mention the app once at most."],
  ["Easier to make", "Rework it so one person can shoot and post it in under 30 minutes with an iPhone. Update the shots, production steps and effort."],
  ["Better ending", "Write a better last beat: something people would send to a friend. Leave the rest alone."],
];

export function PieceSheet({ id, onClose, query, base }: { id: string; onClose: () => void; query: URLSearchParams; /** "/content" or "/calendar" */ base: string }) {
  const { data, error, reload } = useList("content"), c = data?.find((x) => x.id === id);
  if (error && !data) return <Sheet title="Piece" onClose={onClose}><Problem retry={reload}>{error}</Problem></Sheet>;
  if (!data) return <Sheet wide title="Opening" onClose={onClose}><Bones n={4} /></Sheet>;
  if (!c) return <Sheet title="Not here" onClose={onClose}><Empty title="This piece isn’t here" action={<Button onClick={onClose}>Back to the list</Button>}>It may have been deleted, or the link is from another copy of the workspace.</Empty></Sheet>;
  return <Editor key={id} c={c} onClose={onClose} query={query} base={base} />;
}

function Editor({ c: stored, onClose, query, base }: { c: Piece; onClose: () => void; query: URLSearchParams; base: string }) {
  const { save, state, unsaved, settled } = useSaver(stored.id), c = useMemo(() => ({ ...stored, ...unsaved }), [stored, unsaved]), shoot = query.get("shoot") === "1", [publishing, setPublishing] = useState(false), top = useRef<HTMLDivElement>(null);
  const camps = useList("campaign").data ?? [], pics = (useList("asset").data ?? []).filter((a) => a.content_id === c.id);
  const rows = useGet<MetricRow[]>(`/metrics?content_id=${encodeURIComponent(c.id)}`), hasNumbers = !!rows.data?.length;
  const [ask, setAsk] = useState(""), [note, setNote] = useState<{ text: string; rev?: Revision } | null>(null);
  const revs = `/r/content/${c.id}/revisions`;
  const job = useJob(`refine:${c.id}`, async (o) => {
    // The newest version is how it was just before the rewrite
    const rev = (await api<Revision[]>(revs).catch(() => []))[0];
    setNote({ text: o?.changed || "Rewritten.", rev }); refreshAll(revs);
  });
  const rewrite = async (instruction: string) => { setNote(null); await settled(); await job.start("refine", { type: "content", id: c.id, instruction }); setAsk(""); };
  // An open dialog freezes everything outside it, toasts included, so Undo has to come inside while this is open
  useEffect(() => { const w = asks.get(c.id); if (w) { asks.delete(c.id); void rewrite(w); } }, []);

  const to = (nextId: string, change = {}) => go(`${base}/${nextId}${withQuery(query, change)}`);
  const parts = partsOf(c.platform), flags = flagsIn(c), stops = flags.filter((f) => f.level === "stop"), gaps = missing(c);
  const field = (s: string) => { const f = lint(s); return f.length ? <Flags flags={f} /> : undefined; };
  const copyOf = (more: Partial<Piece>) => { const { id: _, created_at: _c, updated_at: _u, ...rest } = c; return add("content", { ...rest, title: `${c.title}, copy`, status: "draft", scheduled_for: null, published_on: null, published_url: "", starred: false, origin: "you", checklist: c.checklist.map((x) => ({ ...x, done: false })), ...more }); };
  const duplicate = async () => { try { await settled(); const n = await copyOf({}); to(n.id, { shoot: null }); toast("Copied. You’re in the copy now."); } catch (e) { say(e); } };
  const adapt = async (platform: Platform) => {
    try {
      await settled();
      const n = await copyOf({ platform, title: `${c.title}, for ${PLATFORMS[platform]}` });
      asks.set(n.id, `This was written for ${PLATFORMS[c.platform]}. Rework it for ${PLATFORMS[platform]} so it feels made for there: the hook, the beats and their labels, the caption, production and where to post it. Keep the idea.`);
      to(n.id, { shoot: null });
    } catch (e) { say(e); }
  };
  const openPublish = () => { setPublishing(true); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "nearest" })); };
  const move = async (s: Status) => {
    if (s === "published") return openPublish();
    const was = { status: c.status, scheduled_for: c.scheduled_for }; setPublishing(false);
    await save(s === "parked" ? { status: s, scheduled_for: null } : { status: s });
    if (s === "parked" && was.scheduled_for) toast("Parked, and off the calendar", { label: "Undo", do: () => void save(was) });
  };
  const pickDay = () => { const e = document.getElementById("c-day") as HTMLInputElement | null; e?.scrollIntoView({ block: "center" }); e?.focus(); try { e?.showPicker(); } catch {} };

  // One sentence on where it stands, one button that moves it on
  const step: { text: string; label: string; do: () => void; also?: ReactNode } = {
    idea: { text: gaps.length ? `Still an idea. It needs ${list(gaps)}.` : "Still an idea, but the words are here.", label: "Start on it", do: () => void move("draft") },
    draft: { text: stops.length ? `${stops[0]!.text}. Fix that before you approve it.` : gaps.length ? `Not finished. It needs ${list(gaps)}.` : "All the parts are in. Read it once more.", label: "Approve", do: () => void move("approved") },
    approved: c.scheduled_for ? { text: stops.length ? `${stops[0]!.text}. Fix that before it goes out.` : c.scheduled_for < today() ? `Was due ${midway(c.scheduled_for)}. No harm done: post it, or move the day.` : `Ready. Goes out ${midway(c.scheduled_for)}.`, label: "I’ve posted it", do: openPublish }
      : { text: "Ready. It needs a day.", label: "Pick a day", do: pickDay, also: <Button kind="plain" onClick={openPublish}>I’ve posted it</Button> },
    published: { text: hasNumbers ? "Out in the world. Update its numbers when they change." : "Out in the world. Give it a day or two, then add its numbers.", label: hasNumbers ? "Update numbers" : "Add numbers", do: () => { top.current?.scrollIntoView({ block: "nearest" }); top.current?.querySelector<HTMLInputElement>("input[inputmode]")?.focus(); } },
    parked: { text: "Parked. It stays out of the way until you want it.", label: "Bring it back", do: () => void move(gaps.length ? "idea" : "draft") },
  }[c.status];

  const saved = <span className="c-saved small soft" role="status">{state === "saving" ? "Saving" : state === "saved" ? "Saved" : ""}{state === "failed" && <button className="c-link" onClick={() => void save({})}>Not saved. Try again</button>}</span>;
  return <Sheet wide title={c.title} onClose={onClose}
    actions={<>{saved}<Button icon kind="plain" aria-label={c.starred ? "Remove star" : "Star it"} aria-pressed={c.starred} className={c.starred ? "c-starred" : ""} onClick={() => void save({ starred: !c.starred })}><Star aria-hidden /></Button></>}
    foot={<><p className="c-step"><StatusTag status={c.status} /><span>{step.text}</span></p>{step.also}<Button kind="main" onClick={step.do}>{step.label}</Button></>}>
    <div className="c-bar"><Segmented label="How to look at it" value={shoot ? "shoot" : "write"} options={[["write", "Write"], ["shoot", VIDEO.includes(c.platform) ? "Shoot" : "Make"]]} onChange={(v) => go(`${base}/${c.id}${withQuery(query, { shoot: v === "shoot" ? "1" : null })}`, true)} />
      <div className="row wrap"><Button sm onClick={() => copy(script(c), "Everything copied")}><ClipboardCopy aria-hidden />Copy it all</Button><Button sm onClick={duplicate} aria-label="Duplicate"><Copy aria-hidden /><span>Duplicate</span></Button><Button sm kind="danger" aria-label="Delete" onClick={() => { void settled().then(() => drop("content", c.id, "Piece deleted")); onClose(); }}><Trash2 aria-hidden /><span>Delete</span></Button></div></div>
    <div ref={top}>{(publishing || c.status === "published") && <Results c={c} rows={rows.data ?? []} save={save} reload={() => { rows.reload(); refreshAll("/metrics?key"); refreshAll("/summary"); }} cancel={() => setPublishing(false)} done={() => setPublishing(false)} />}</div>
    {shoot ? <Shoot c={c} /> : <div className="c-edit">
      <div className="stack loose">
        <Working job={job} label="Rewriting" />
        {note && <div className="notice" role="status"><Tick aria-hidden /><div className="grow">{note.text}</div>{note.rev && <Button sm onClick={() => { void save(pick(note.rev!.data)); setNote(null); }}>Undo</Button>}<button aria-label="Dismiss" className="c-x" onClick={() => setNote(null)}><X /></button></div>}
        {/* Locked while it's being rewritten: the answer replaces every word */}
        <fieldset disabled={job.running} className="stack loose c-words">
          <div className="c-hook"><TextField label="Hook: the first thing people see or hear" multiline value={c.hook} placeholder="The line that makes someone stop" onSave={(hook) => save(c.title === "Untitled" && hook.trim() ? { hook, title: hook.trim().split("\n")[0]!.slice(0, 60) } : { hook })} hint={field(c.hook)} /></div>
          <TextField label="The idea, in a sentence" multiline value={c.concept} onSave={(concept) => save({ concept })} />
          <Beats c={c} parts={parts} save={save} />
          <div className="stack">
            <TextField label="Caption" multiline value={c.caption} onSave={(caption) => save({ caption })} hint={field(c.caption)} />
            <TextField label="Call to action: the one thing to ask for" value={c.cta} onSave={(cta) => save({ cta })} hint={field(c.cta)} />
            {c.caption && <div><CopyButton text={c.caption} label="Copy caption" /></div>}
          </div>
          <section className="stack"><h3>Making and posting it</h3>
            <TextField label="How it should look" multiline value={c.visual} onSave={(visual) => save({ visual })} />
            <TextField label="Steps to make it" multiline value={c.production} onSave={(production) => save({ production })} />
            <TextField label="Where and how to post it" multiline value={c.distribution} onSave={(distribution) => save({ distribution })} />
          </section>
          <section className="stack"><h3>Why it might work</h3>
            <TextField label="Who it’s for" multiline value={c.audience} onSave={(audience) => save({ audience })} />
            <TextField label="The bet: what we expect, and the number that would prove it wrong" multiline value={c.hypothesis} onSave={(hypothesis) => save({ hypothesis })} />
          </section>
        </fieldset>
      </div>

      <aside className="stack loose">
        <section className="stack c-ask" aria-label="Rewrite with AI"><h3>Ask for a change</h3>
          <div className="row wrap" style={{ gap: 6 }}>{QUICK.map(([l, i]) => <Button sm key={l} disabled={job.running} onClick={() => rewrite(i)}>{l}</Button>)}</div>
          <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) void rewrite(ask.trim()); }}>
            <textarea className="input" rows={2} aria-label="Say what to change" placeholder="Or say it your way: set it in a kitchen, lose the second shot" value={ask} disabled={job.running} onChange={(e) => setAsk(e.target.value)} />
            <div><AIButton sm type="submit" disabled={job.running || !ask.trim()}>Rewrite it</AIButton></div>
          </form>
          <Field label="Make a version for" hint="Starts a copy. This one stays as it is."><select className="input" value="" disabled={job.running} onChange={(e) => e.target.value && void adapt(e.target.value as Platform)}><option value="">Choose a platform</option>{pairs(PLATFORMS).filter(([k]) => k !== c.platform).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
        </section>
        <section className="stack"><h3>Plan</h3>
          <Select label="Status" value={c.status} options={STATUSES.map((s) => [s, statusLabel(s)] as const)} onChange={(s) => void move(s)} />
          {c.status !== "published" && <><DateField id="c-day" label="Day to post" value={c.scheduled_for} onSave={(scheduled_for) => save({ scheduled_for })} />
            {c.scheduled_for && <div className="row wrap"><Button sm onClick={() => void save({ scheduled_for: null })}><X aria-hidden />Take off the calendar</Button></div>}</>}
          {dayOf(c) && <Link className="c-more" to={`/calendar?on=${dayOf(c)}`}><CalendarDays aria-hidden />See {short(dayOf(c)!)} on the calendar</Link>}
          <Select label="Campaign" value={c.campaign_id ?? ""} options={[["", "None"], ...camps.map((x) => [x.id, x.name] as const)]} onChange={(v) => void save({ campaign_id: v || null })} />
          {c.campaign_id && camps.some((x) => x.id === c.campaign_id) && <Link className="c-more" to={`/campaigns/${c.campaign_id}`}><Megaphone aria-hidden />Open the campaign</Link>}
          <Select label="Platform" value={c.platform} options={pairs(PLATFORMS)} onChange={(platform) => void save({ platform })} />
          <Select label="Territory: the kind of idea" value={c.territory} options={pairs(TERRITORIES)} onChange={(territory: Territory) => void save({ territory })} />
          <Select label="Time to make" value={c.effort} options={[["S", "Under 30 minutes"], ["M", "Under 2 hours"], ["L", "More than 2 hours"]]} onChange={(effort) => void save({ effort })} />
          <TextField label="Working title, only you see it" value={c.title} onSave={(t) => save({ title: t.trim() || "Untitled" })} />
        </section>
        <Checklist c={c} save={save} flags={flags} />
        <section className="stack"><h3>Pictures</h3>
          {pics.length > 0 && <div className="c-pics">{pics.map((a) => <Link key={a.id} to={`/assets/${a.id}`} title={a.name}>{a.file ? <img src={`/api/files/${a.file}`} alt={a.name} loading="lazy" /> : <span className="small">{a.name}</span>}</Link>)}</div>}
          <Link className="c-more" to={`/assets?content=${c.id}`}><ImagePlus aria-hidden />{pics.length ? "Add or change pictures" : "Make a picture for this"}</Link>
        </section>
        <Versions c={c} path={revs} save={save} />
      </aside>
    </div>}
  </Sheet>;
}
const list = (xs: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(xs);

// ── Shots, slides or paragraphs ──
let made = 0;
function Beats({ c, parts, save }: { c: Piece; parts: ReturnType<typeof partsOf>; save: (p: Partial<Piece>) => Promise<unknown> }) {
  type Row = Beat & { key: number };
  const [rows, setRows] = useState<Row[]>(() => c.beats.map((b) => ({ ...b, key: ++made }))), now = useRef(rows), waiting = useRef(0), box = useRef<HTMLDivElement>(null);
  const bare = (xs: Row[]) => xs.map(({ label, say, show }) => ({ label, say, show }));
  const put = (xs: Row[]) => { now.current = xs; setRows(xs); };
  const commit = (xs: Row[]) => { put(xs); waiting.current++; void save({ beats: bare(xs) }).finally(() => waiting.current--); };
  // Someone else changed them: a rewrite, or an older version brought back
  useEffect(() => { if (!waiting.current && JSON.stringify(bare(now.current)) !== JSON.stringify(c.beats)) put(c.beats.map((b, i) => ({ ...b, key: now.current[i]?.key ?? ++made }))); }, [c.beats]);
  const set = (key: number, p: Partial<Beat>) => commit(now.current.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const shift = (key: number, by: number) => { const xs = [...now.current], i = xs.findIndex((r) => r.key === key), j = i + by; if (i < 0 || j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j]!, xs[i]!]; commit(renumber(xs)); };
  // "Slide 3" follows its place. Times are the owner's to set
  const renumber = (xs: Row[]) => xs.map((r, i) => (/^(slide|frame|post) \d+$/i.test(r.label) ? { ...r, label: r.label.replace(/\d+/, String(i + 1)) } : r));
  const more = () => { const n = now.current.length + 1; commit([...now.current, { label: ["slide", "frame", "post"].includes(parts.one) ? `${parts.one[0]!.toUpperCase()}${parts.one.slice(1)} ${n}` : "", say: "", show: "", key: ++made }]); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(".c-beat:last-of-type textarea")?.focus()); };
  const remove = (key: number) => { const was = now.current; commit(renumber(was.filter((r) => r.key !== key))); toast(`${parts.one[0]!.toUpperCase()}${parts.one.slice(1)} removed`, { label: "Undo", do: () => commit(was) }); };
  return <section className="stack" ref={box}><div className="row between"><h3>{parts.many}</h3>{rows.length > 0 && <span className="small soft">{plural(rows.length, parts.one)}</span>}</div>
    {rows.map((r, i) => <div className="c-beat" key={r.key} role="group" aria-label={`${parts.one} ${i + 1}`}>
      <div className="c-beat-head"><TextField label={parts.label} value={r.label} placeholder={VIDEO.includes(c.platform) ? "0–2s" : ""} onSave={(label) => set(r.key, { label })} />
        <div className="row"><Button icon sm kind="plain" aria-label={`Move ${parts.one} ${i + 1} up`} aria-disabled={i === 0} onClick={() => shift(r.key, -1)}><ArrowUp /></Button><Button icon sm kind="plain" aria-label={`Move ${parts.one} ${i + 1} down`} aria-disabled={i === rows.length - 1} onClick={() => shift(r.key, 1)}><ArrowDown /></Button><Button icon sm kind="plain" aria-label={`Remove ${parts.one} ${i + 1}`} onClick={() => remove(r.key)}><X /></Button></div></div>
      <div className="c-beat-body"><div className="c-say"><TextField label={parts.say} multiline value={r.say} onSave={(say) => set(r.key, { say })} hint={lint(r.say).length ? <Flags flags={lint(r.say)} /> : undefined} /></div><TextField label={parts.show} multiline value={r.show} onSave={(show) => set(r.key, { show })} /></div>
    </div>)}
    <div><Button sm onClick={more}><Plus aria-hidden />Add a {parts.one}</Button></div>
  </section>;
}

function Checklist({ c, save, flags }: { c: Piece; save: (p: Partial<Piece>) => unknown; flags: Flag[] }) {
  const [text, set] = useState(""), done = c.checklist.filter((x) => x.done).length;
  return <section className="stack"><div className="row between"><h3>Before it goes out</h3>{c.checklist.length > 0 && <span className="small soft num">{done} of {c.checklist.length}</span>}</div>
    {flags.length > 0 && <div className={`notice ${flags.some((f) => f.level === "stop") ? "bad" : "warn"}`}><div className="stack tight">{flags.map((f) => <span key={f.text}>{f.text}{f.level === "stop" ? ", so this isn’t true" : ", which isn’t how Sinced sounds"}.</span>)}</div></div>}
    <div className="stack tight">{c.checklist.map((x, i) => <div className="c-check" key={x.text + i}><Check checked={x.done} onChange={(v) => save({ checklist: c.checklist.map((y, j) => (j === i ? { ...y, done: v } : y)) })}>{x.text}</Check><button aria-label={`Remove “${x.text}”`} onClick={() => save({ checklist: c.checklist.filter((_, j) => j !== i) })}><X /></button></div>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { save({ checklist: [...c.checklist, { text: text.trim(), done: false }] }); set(""); } }}><input className="input" aria-label="Add something to check" placeholder="Something else to check" value={text} onChange={(e) => set(e.target.value)} /><Button icon type="submit" aria-label="Add to the checklist" disabled={!text.trim()}><Plus /></Button></form>
    {!c.checklist.length && <div><Button sm onClick={() => save({ checklist: DEFAULT_CHECKLIST.map((text) => ({ text, done: false })) })}>Use the usual checklist</Button></div>}
  </section>;
}

// ── It went out: the link, the day, then what happened ──
const COUNTS = (Object.keys(METRICS) as MetricKey[]).filter((k) => METRICS[k].group === "content");
const url = (s: string) => { const t = s.trim(); return !t || /^https?:\/\//i.test(t) ? t : `https://${t}`; };
function Results({ c, rows, save, reload, cancel, done }: { c: Piece; rows: MetricRow[]; save: (p: Partial<Piece>) => Promise<unknown>; reload: () => void; cancel: () => void; done: () => void }) {
  const [link, setLink] = useState(c.published_url), [on, setOn] = useState(today()), [n, setN] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const best = newest(rows), latest = COUNTS.map((k) => best.get(`${c.id}|${k}`)).filter((x): x is MetricRow => !!x), typed = Object.entries(n).filter(([, v]) => v.trim());
  const bad = typed.filter(([, v]) => !/^\d+$/.test(v.replace(/[,\s]/g, "")));
  if (c.status !== "published") return <form className="c-results stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await edit("content", c.id, { status: "published", published_url: url(link), published_on: on, scheduled_for: on }); done(); toast("Marked as published"); } catch (x) { say(x); } setBusy(false); }}>
    <h2>Nice. When did it go out?</h2><p className="soft">This only records it here. Posting itself happens in the app you post from.</p>
    <div className="c-two"><Field label="Link to the post, if you have it"><input className="input" type="text" inputMode="url" autoFocus placeholder="instagram.com/reel/…" value={link} onChange={(e) => setLink(e.target.value)} /></Field><Field label="Day it went out"><input className="input" type="date" required max={today()} value={on} onChange={(e) => setOn(e.target.value)} /></Field></div>
    <div className="row wrap"><Button kind="main" type="submit" disabled={busy || !on}><Send aria-hidden />Mark as published</Button><Button kind="plain" onClick={cancel}>Not yet</Button></div>
  </form>;
  const add = async () => {
    setBusy(true);
    try { await api("/metrics", "POST", typed.map(([key, v]) => ({ on, key, value: Number(v.replace(/[,\s]/g, "")), source: "manual", content_id: c.id }))); setN({}); reload(); toast(`${plural(typed.length, "number")} saved`); } catch (e) { say(e); }
    setBusy(false);
  };
  const wipe = async (r: MetricRow) => { try { await api(`/metrics/${r.id}`, "DELETE"); reload(); toast(`${METRICS[r.key].label} removed`, { label: "Undo", do: () => { const { id: _, ...m } = r; void api("/metrics", "POST", [m]).then(reload, say); } }); } catch (e) { say(e); } };
  return <section className="c-results stack">
    <div className="row between wrap"><h2>How it did</h2>{c.published_url && <a href={c.published_url} target="_blank" rel="noreferrer">Open the post</a>}</div>
    {latest.length > 0 ? <dl className="c-nums">{latest.map((r) => <div key={r.key}><dt className="small soft">{METRICS[r.key].label}</dt><dd><span className="big num">{number(r.value)}</span></dd><dd className="row wrap" style={{ gap: 4 }}><SourceTag source={r.source} /><span className="small soft">{short(r.on)}</span>{r.source === "manual" && <button className="c-x" aria-label={`Remove ${METRICS[r.key].label.toLowerCase()} from ${short(r.on)}`} onClick={() => wipe(r)}><X /></button>}</dd></div>)}</dl>
      : <p className="soft">No numbers yet. Open the post’s insights and copy over what you can see. Any one of them helps; saves and sends say the most.</p>}
    <details open={!latest.length}><summary>{latest.length ? "Add newer numbers" : "Add numbers"}</summary><form className="stack" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <div className="c-grid">{COUNTS.map((k) => <Field key={k} label={METRICS[k].label} bad hint={bad.some(([b]) => b === k) ? "Whole numbers only" : undefined}><input className="input num" inputMode="numeric" placeholder="–" value={n[k] ?? ""} onChange={(e) => setN({ ...n, [k]: e.target.value })} /></Field>)}
        <Field label="As of"><input className="input" type="date" required max={today()} value={on} onChange={(e) => setOn(e.target.value)} /></Field></div>
      <div className="row wrap"><Button type="submit" kind={typed.length ? "main" : undefined} disabled={busy || !typed.length || bad.length > 0 || !on}>Save numbers</Button><span className="small soft">Type the totals so far, not the change since last time.</span></div>
    </form></details>
    <details><summary>Link and day</summary><div className="c-two" style={{ marginTop: 12 }}><TextField label="Link to the post" value={c.published_url} onSave={(v) => save({ published_url: url(v) })} /><DateField label="Day it went out" value={c.published_on} onSave={(d) => d && save({ published_on: d, scheduled_for: d })} /></div></details>
  </section>;
}

// ── For the kitchen table: big words, one shot at a time, tick as you go ──
function Shoot({ c }: { c: Piece }) {
  const parts = partsOf(c.platform), slot = `growth.shot.${c.id}`;
  const [ticked, set] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(slot) ?? "[]"); } catch { return []; } });
  const flip = (i: number) => { const n = ticked.includes(i) ? ticked.filter((x) => x !== i) : [...ticked, i]; set(n); try { localStorage.setItem(slot, JSON.stringify(n)); } catch {} };
  const part = (h: string, t: string, button?: ReactNode) => t && <section><div className="row between"><h3>{h}</h3>{button}</div><p className="pre">{t}</p></section>;
  return <div className="c-shoot">
    <blockquote>{words(c)}</blockquote>
    {c.beats.length ? <ol>{c.beats.map((b, i) => { const on = ticked.includes(i); return <li key={i} className={on ? "on" : ""}><button aria-pressed={on} aria-label={`${parts.one} ${i + 1} done`} onClick={() => flip(i)}>{on && <Tick aria-hidden />}</button><div>{b.label && <span className="soft num">{b.label}</span>}{b.say && <p className="say pre">{b.say}</p>}{b.show && <p className="soft pre">{b.show}</p>}</div></li>; })}</ol> : <p className="soft">No {parts.many.toLowerCase()} yet. Add them in Write.</p>}
    {part("How it should look", c.visual)}{part("Steps", c.production)}
    {part("Caption", c.caption, <Button sm onClick={() => copy(c.caption, "Caption copied")}><Copy aria-hidden />Copy</Button>)}{part("Ask for", c.cta)}{part("Posting it", c.distribution)}
  </div>;
}

// ── Earlier versions ──
type Revision = { n: number; at: string; why: string; data: Omit<Piece, "id" | "created_at" | "updated_at"> };
const pick = (d: Partial<Piece>) => Object.fromEntries(TEXT.map((k) => [k, d[k]])) as Partial<Piece>;
/** The words as they were, for telling versions apart */
const old = (d: Partial<Piece>, k: keyof Piece) => (k === "beats" ? (d.beats ?? []).map((b) => b.say || b.show).filter(Boolean).join(" / ") : k === "territory" ? TERRITORIES[d.territory!] : k === "effort" || d[k] === "Untitled" ? "" : String(d[k] ?? ""));
const NAMES: Partial<Record<keyof Piece, string>> = { title: "title", concept: "idea", hook: "hook", beats: "script", caption: "caption", cta: "call to action", visual: "look", production: "steps", distribution: "posting", audience: "audience", hypothesis: "bet", territory: "territory", effort: "time to make" };
const when = (iso: string) => { const d = new Date(iso); return `${relative(d.toLocaleDateString("en-CA"))}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; };
function Versions({ c, path, save }: { c: Piece; path: string; save: (p: Partial<Piece>) => Promise<unknown> }) {
  const [open, setOpen] = useState(false), { data, error, reload } = useGet<Revision[]>(open ? path : null);
  useEffect(() => { if (open) reload(); }, [c.updated_at, open]);
  // Each one is how the piece stood before a change. Typing saves often, so a run of edits to the same words shows once
  const rows = useMemo(() => {
    const out: { rev: Revision; changed: (keyof Piece)[] }[] = [];
    (data ?? []).forEach((rev, i) => {
      const next: Partial<Piece> = i ? data![i - 1]!.data : c, changed = TEXT.filter((k) => JSON.stringify(rev.data[k]) !== JSON.stringify(next[k])), last = out.at(-1);
      if (!changed.some((k) => old(rev.data, k))) return; // nothing was there before, so nothing to go back to
      if (last && !last.rev.why && !rev.why && last.changed.join() === changed.join()) last.rev = rev; else out.push({ rev, changed });
    });
    return out;
  }, [data, c]);
  return <details className="c-versions" onToggle={(e) => setOpen(e.currentTarget.open)}><summary><History aria-hidden />Earlier versions</summary>
    {error ? <Problem retry={reload}>{error}</Problem> : open && !data ? <Bones n={2} h={48} /> : rows.length ? <ol>{rows.map(({ rev, changed }) => <li key={rev.n}>
      <b>Before {rev.why ? `“${rev.why.length > 60 ? rev.why.slice(0, 60) + "…" : rev.why}”` : `the ${list(changed.map((k) => NAMES[k]!))} changed`}</b><span className="small soft">Written {when(rev.at).replace(/^T/, "t").replace(/^Y/, "y")}</span><q>{old(rev.data, changed.find((k) => k !== "title" && old(rev.data, k)) ?? "title")}</q>
      <Button sm onClick={() => { const was = pick(c); void save(pick(rev.data)).then(() => toast("Those words are back", { label: "Undo", do: () => void save(was) })); }}>Bring these words back</Button></li>)}</ol>
      : <p className="soft">Nothing yet. Every change to the words is kept here, so you can always go back.</p>}
  </details>;
}
