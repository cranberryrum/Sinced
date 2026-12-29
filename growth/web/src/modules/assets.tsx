// Pictures: cards made from templates, and photos to put behind them.
import { ArrowLeft, ArrowRight, Copy, Download, ImagePlus, Layers, Plus, Trash2, Upload, X } from "lucide-react";
import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { lint } from "../../../shared/facts.ts";
import type { Rec } from "../../../shared/schema.ts";
import { add, api, drop, edit, refresh, say, useGet, useJob, useList } from "../api.ts";
import { clean, entry, fileName, find, fontsReady, FORMATS, GROUPS, isDay, LIMIT, placed, png, save, shadeNeeded, shadeOf, slidesOf, spoken, svg, TEMPLATES, THEMES, THEME_NAMES, UNITS, zip, type Field as Key, type Format, type Group, type Params, type Template } from "../cards/index.ts";
import { full, plural, today } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Check, copy, CopyButton, Empty, Eyes, Field, Head, Problem, Segmented, Select, Sheet, TextField, toast, Working } from "../ui.tsx";
import "./assets.css";

type Asset = Rec<"asset">;
const src = (file: string) => `/api/files/${encodeURIComponent(file)}`;
const store = { get: (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } }, set: (k: string, v: unknown) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
/** The same page with some of the query changed */
const here = (path: string, change: Record<string, string | null> = {}) => { const q = new URLSearchParams(location.search); for (const [k, v] of Object.entries(change)) v ? q.set(k, v) : q.delete(k); return `/assets${path}${q.size ? "?" + q : ""}`; };
const home = () => go(here("", { t: null, photo: null }));

let ready = false;
/** Cards measure their own text, so nothing is drawn until the font is in */
function useFonts() {
  const [ok, set] = useState(ready), [bad, setBad] = useState(false);
  useEffect(() => { if (!ok) fontsReady().then(() => { ready = true; set(true); }, () => setBad(true)); }, [ok]);
  return { ok, bad };
}
/** A real render of a card, not a picture of one */
const Art = memo(function Art({ t, p, slide = 0, hide }: { t: Template; p: Params; slide?: number; hide?: boolean }) {
  const { ok, bad } = useFonts(), markup = useMemo(() => (ok ? svg(t, p, slide) : ""), [ok, t, p, slide]), box = { aspectRatio: `360 / ${FORMATS[p.format].h}` };
  if (bad) return <div className="a-art" style={box}><Problem>The font didn’t load. Reload the page.</Problem></div>;
  return ok ? <div className="a-art" style={box} role={hide ? undefined : "img"} aria-hidden={hide} aria-label={hide ? undefined : spoken(t, p, slide)} dangerouslySetInnerHTML={{ __html: markup }} /> : <div className="a-art bone" style={box} />;
});

export default function Pictures() {
  const { parts, query } = useRoute(), list = useList("asset"), id = parts[1], view = query.get("view") === "saved" ? "saved" : "templates";
  const open = id && id !== "new" && id !== "picture" ? list.data?.find((a) => a.id === id) : undefined, t = find(query.get("t") ?? "");
  return <>
    <Head title="Pictures" actions={<Button onClick={() => go(here("/picture"))}><ImagePlus aria-hidden />Add a photo</Button>}>Cards that count, in sizes that fit where they’re going.</Head>
    <For id={query.get("content")} />
    <div className="row wrap a-bar"><Segmented label="Show" value={view} options={[["templates", "Templates"], ["saved", `Saved${list.data?.length ? ` (${list.data.length})` : ""}`]]} onChange={(v) => go(here("", { view: v === "saved" ? v : null, q: null, kind: null, in: null }), true)} /></div>
    {list.error && !list.data ? <Problem retry={list.reload}>{list.error}</Problem> : view === "saved" ? <Saved list={list.data} /> : <Gallery />}
    {id === "new" && t && (list.data || !query.get("photo")) && <Editor key={t.id} t={t} assets={list.data ?? []} />}
    {id === "new" && !t && <Sheet title="No such template" onClose={home}><Empty title="That template is gone" action={<Button onClick={home}>See the templates</Button>} /></Sheet>}
    {id === "picture" && <MakePicture />}
    {open && (open.kind === "image" ? <Photo key={open.id} a={open} /> : find(open.template) ? <Editor key={open.id} t={find(open.template)!} rec={open} assets={list.data ?? []} /> : <Photo key={open.id} a={open} />)}
    {id && !open && list.data && id !== "new" && id !== "picture" && <Sheet title="Not found" onClose={home}><Empty title="This picture isn’t here">It may have been deleted.</Empty></Sheet>}
  </>;
}
/** When you came from a piece of content, say so and keep a way back */
function For({ id }: { id: string | null }) {
  const c = useGet<Rec<"content">>(id ? `/r/content/${encodeURIComponent(id)}` : null);
  if (!id) return null;
  return <div className="notice a-for"><Layers aria-hidden /><div className="grow">{c.error ? "That piece of content is gone. Pictures you save won’t be attached." : <>What you save goes with <b>“{c.data?.title ?? "your piece"}”</b>.</>}</div>{!c.error && <Link className="btn sm" to={`/content/${id}`}><ArrowLeft aria-hidden />Back to it</Link>}<Button sm kind="plain" onClick={() => go(here("", { content: null }), true)}>Don’t attach</Button></div>;
}

// ── Templates ──
type Words = { label: string; number: string; start: string };
const WORDS = "growth.cards.words", NONE: Words = { label: "", number: "", start: "" };
const draftKey = (t: Template) => `growth.cards.draft.${t.id}`;
/** Your own words, wherever a template counts something */
function withWords(t: Template, w: Words): Partial<Params> {
  if (!t.fields.includes("label") || !w.label.trim()) return t.start;
  const n = Math.min(LIMIT.number, Math.max(0, parseInt(w.number, 10) || 0));
  return { ...t.start, label: w.label, ...(isDay(w.start) ? { start: w.start } : w.number ? { start: null, number: n } : {}) };
}
const START = ["look", "pile", "sign", "receipt", "guess", "together"];
function Tile({ t, p, small }: { t: Template; p: Params; small?: boolean }) {
  return <Link className="a-tile" to={here("/new", { t: t.id })}>
    {t.id === "guess" && !small ? <span className="a-pair"><Art t={t} p={p} hide /><Art t={t} p={p} slide={1} hide /></span> : t.slides ? <span className="a-stack"><Art t={t} p={p} hide /></span> : <Art t={t} p={p} hide />}
    <b>{t.name}</b><span className="soft">{t.about}</span></Link>;
}
function Gallery() {
  const { query } = useRoute(), size = (Object.hasOwn(FORMATS, query.get("size") ?? "") ? query.get("size") : null) as Format | null;
  const [w, set] = useState<Words>(() => ({ ...NONE, ...store.get(WORDS) })), put = (x: Partial<Words>) => set((o) => { const n = { ...o, ...x }; store.set(WORDS, n); return n; });
  const filled = useMemo(() => TEMPLATES.map((t) => ({ t, p: clean({ ...withWords(t, w), ...(size ? { format: size } : {}) }, t.start) })), [w, size]);
  return <>
    <section className="card a-try" aria-label="Try your own words">
      <Field label="What are you counting?"><input className="input" value={w.label} maxLength={LIMIT.label} placeholder="Moved to Lisbon" onChange={(e) => put({ label: e.target.value })} /></Field>
      <Field label="Since this date"><input className="input" type="date" value={w.start} onChange={(e) => put({ start: e.target.value })} /></Field>
      <Field label="Or this many days"><input className="input num" inputMode="numeric" value={w.start ? "" : w.number} disabled={!!w.start} placeholder="137" onChange={(e) => put({ number: e.target.value.replace(/\D/g, "").slice(0, 5) })} /></Field>
      <Button kind="plain" disabled={!w.label && !w.number && !w.start} onClick={() => put(NONE)}>Clear</Button>
    </section>
    <div className="row wrap a-bar"><Segmented label="Size" value={size ?? "auto"} options={[["auto", "Best size"], ...Object.entries(FORMATS).map(([k, f]) => [k, f.name] as const)]} onChange={(v) => go(here("", { size: v === "auto" ? null : v }), true)} /></div>
    <section className="a-start"><h2>Start with these</h2><div className="a-grid">{START.map((id) => filled.find((x) => x.t.id === id)!).map(({ t, p }) => <Tile key={t.id} t={t} p={p} small />)}</div></section>
    <div className="a-groups">{(Object.keys(GROUPS) as Group[]).map((g) => <section key={g} className="a-group" data-n={Math.min(5, TEMPLATES.filter((t) => t.group === g).length + (g === "campaign" ? 1 : 0))}><h2>{GROUPS[g]}</h2><div className="a-grid">{filled.filter((x) => x.t.group === g).map(({ t, p }) => <Tile key={t.id} t={t} p={p} />)}</div></section>)}</div>
  </>;
}

// ── Saved ──
function Saved({ list }: { list?: Asset[] }) {
  const { query } = useRoute(), q = (query.get("q") ?? "").trim().toLowerCase(), kind = query.get("kind") ?? "", within = query.get("in") ?? "";
  if (!list) return <Bones n={2} h={220} />;
  const names = [...new Set(list.map((a) => a.collection).filter(Boolean))].sort();
  const shown = list.filter((a) => (!kind || a.kind === kind) && (!within || a.collection === within) && (!q || [a.name, a.collection, a.prompt, a.template, JSON.stringify(a.params)].join(" ").toLowerCase().includes(q))).sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!list.length) return <div className="card"><Empty title="Nothing saved yet" action={<Button kind="main" onClick={() => go(here("", { view: null }), true)}>See the templates</Button>}>Cards you save and photos you add turn up here.</Empty></div>;
  return <>
    <div className="row wrap a-bar">
      <input className="input a-search" type="search" aria-label="Search pictures" placeholder="Search" value={query.get("q") ?? ""} onChange={(e) => go(here("", { q: e.target.value }), true)} />
      <Segmented label="Kind" value={kind} options={[["", "Everything"], ["card", "Cards"], ["image", "Photos"]]} onChange={(v) => go(here("", { kind: v }), true)} />
      {names.length > 0 && <div className="a-narrow"><Select hideLabel label="Collection" value={within} options={[["", "Every collection"], ...names.map((n) => [n, n] as const)]} onChange={(v) => go(here("", { in: v }), true)} /></div>}
    </div>
    {shown.length ? <div className="a-grid a-lib">{shown.map((a) => <Link key={a.id} className="a-tile" to={here("/" + a.id)}><Thumb a={a} /><b className="clip">{a.name}</b><span className="soft clip">{a.kind === "image" ? "Photo" : find(a.template)?.name ?? "Card"}{a.collection && `, ${a.collection}`}</span></Link>)}</div>
      : <div className="card"><Empty title="No match" action={<Button onClick={() => go(here("", { q: null, kind: null, in: null }), true)}>Show everything</Button>}>Nothing saved fits that search.</Empty></div>}
  </>;
}
function Thumb({ a }: { a: Asset }) {
  const [bad, setBad] = useState(false), t = find(a.template), p = useMemo(() => (t ? clean(a.params, t.start) : null), [a.params, t]);
  if (a.file && !bad) return <span className="a-photo"><img src={src(a.file)} alt="" loading="lazy" onError={() => setBad(true)} /></span>;
  return <span className="a-photo">{t && p ? <Art t={t} p={p} hide /> : <span className="soft">The file is missing</span>}</span>;
}

// ── Where it's kept ──
function Kept({ list, collection, content, onCollection, onContent }: { list: Asset[]; collection: string; content: string | null; onCollection: (v: string) => void; onContent: (v: string | null) => void }) {
  const pieces = useList("content").data ?? [], id = useId(), names = [...new Set(list.map((a) => a.collection).filter(Boolean))].sort(), [v, set] = useState(collection);
  useEffect(() => set(collection), [collection]);
  const gone = content && pieces.length > 0 && !pieces.some((c) => c.id === content);
  return <>
    <Field label="Collection" hint="A name to group pictures by"><input className="input" list={id} value={v} maxLength={60} placeholder="January, Guess and see" onChange={(e) => set(e.target.value)} onBlur={() => v.trim() !== collection && onCollection(v.trim())} /><datalist id={id}>{names.map((n) => <option key={n} value={n} />)}</datalist></Field>
    <Select label="Goes with" value={content ?? ""} options={[["", "Nothing yet"], ...(gone ? [[content, "A piece that was deleted"] as const] : []), ...[...pieces].sort((a, b) => a.title.localeCompare(b.title)).map((c) => [c.id, c.title] as const)]} onChange={(x) => onContent(x || null)} />
    {content && !gone && <Link to={`/content/${content}`}>Open that piece</Link>}
  </>;
}

// ── Editor ──
async function upload(b: Blob, name: string) { const f = new FormData(); f.append("file", b, name); return api<{ file: string; width: number; height: number }>("/files", "POST", f); }
const LABELS: Record<Key, string> = { label: "What it’s been since", count: "The number", join: "Joining word", top: "Top line", title: "Headline", note: "Smaller line", points: "Lines", versus: "The two amounts", total: "Out of", day: "The date" };
const title = (t: Template, p: Params) => `${t.name}: ${t.fields[0] === "title" ? p.title : p.label || p.title}`.replace(/: $/, "").slice(0, 120);

function Editor({ t, rec, assets }: { t: Template; rec?: Asset; assets: Asset[] }) {
  const { query } = useRoute(), forId = query.get("content");
  const [p, set] = useState<Params>(() => {
    if (rec) return clean(rec.params, t.start);
    const words = store.get(WORDS), base = clean(store.get(draftKey(t)) ?? { ...withWords(t, { ...NONE, ...words }), ...(query.get("size") ? { format: query.get("size") } : {}) }, t.start), a = t.photo ? assets.find((x) => x.id === query.get("photo") && x.file) : undefined;
    return a ? clean({ ...base, photo: { file: a.file, w: a.width || 1080, h: a.height || 1080 } }, t.start) : base;
  });
  const [slide, setSlide] = useState(0), [big, setBig] = useState(false), [busy, setBusy] = useState(""), [collection, setCollection] = useState(rec?.collection ?? ""), [content, setContent] = useState(rec ? rec.content_id : forId), [state, setState] = useState<"" | "saving" | "saved" | "failed">("");
  const slides = slidesOf(t, p), at = Math.min(slide, slides.length - 1), latest = useRef(p), dirty = useRef(false), queue = useRef(Promise.resolve()), touched = useRef(false);
  latest.current = p;
  const change = (x: Partial<Params>) => { dirty.current = touched.current = true; set((o) => clean({ ...o, ...x }, t.start)); };

  // A saved card saves itself: its settings first, then a fresh picture. One at a time, newest last
  const draw = async (q: Params) => { const files = []; for (let i = 0; i < slidesOf(t, q).length; i++) files.push(await upload(await png(t, q, i), "card.png")); return { file: files[0]!.file, width: files[0]!.width, height: files[0]!.height, params: { ...q, files: files.map((f) => f.file), drawn: today() } }; };
  const keep = () => {
    if (!rec || !dirty.current) return;
    dirty.current = false; setState("saving"); const q = latest.current;
    queue.current = queue.current.then(async () => { await edit("asset", rec.id, { name: title(t, q), ...(await draw(q)) }); setState(dirty.current ? "saving" : "saved"); }).catch((e) => { dirty.current = true; setState("failed"); say(e); });
  };
  const keepRef = useRef(keep); keepRef.current = keep;
  useEffect(() => {
    if (!touched.current) return;
    if (!rec) { store.set(draftKey(t), p); return; }
    setState("saving"); const a = setTimeout(() => edit("asset", rec.id, { params: { ...rec.params, ...p } }).catch(() => {}), 500), b = setTimeout(() => keepRef.current(), 1400);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [p]);
  useEffect(() => () => keepRef.current(), []);

  // Busy buttons stay focusable: disabling one throws keyboard focus out of the sheet
  const work = async (what: string, f: () => Promise<unknown>) => { if (busy) return; setBusy(what); try { await f(); } catch (e) { say(e); } finally { setBusy(""); } };
  const scale = big ? 2 : 1, name = title(t, p);
  const pack = (formats: Format[]) => work("zip", async () => {
    const items: { name: string; blob: Blob }[] = [];
    for (const format of formats) for (const [i, s] of slides.entries()) { const q = { ...p, format }; items.push({ name: fileName(name, q, slides.length > 1 ? `${i + 1} ${s}` : undefined, scale), blob: await png(t, q, i, scale) }); }
    save(await zip(items), fileName(name, p).replace(/-\w+\.png$/, "") + ".zip"); toast(`Downloaded ${plural(items.length, "picture")} in a zip`);
  });
  const create = () => work("save", async () => {
    const r = await add("asset", { name, kind: "card", template: t.id, collection, content_id: content, provider: "Card studio", ...(await draw(p)) });
    store.set(draftKey(t), null); go(here("/" + r.id, { t: null, photo: null }), true);
    toast(content ? "Saved and attached" : "Saved", content ? { label: "Back to the piece", do: () => go(`/content/${content}`) } : undefined);
  });
  const e = entry(p), old = rec && p.start && typeof rec.params.drawn === "string" && isDay(rec.params.drawn) ? entry(p, rec.params.drawn) : null;
  const flags = lint([p.top, p.title, p.note, p.label, p.join, ...p.points.flatMap((x) => [x.title, x.text])].join(". ")).filter((f) => f.level === "stop");
  const canCopy = typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

  return <Sheet wide title={rec ? rec.name : t.name} onClose={home} actions={rec && <><span className="soft small a-state" role="status">{state === "saving" ? "Saving" : state === "saved" ? "Saved" : state === "failed" ? "Not saved" : ""}</span><Button icon kind="danger" aria-label="Delete" onClick={() => { dirty.current = false; void drop("asset", rec.id, "Picture deleted").then(home); }}><Trash2 /></Button></>}
    foot={<>
      {!rec && <Button kind="main" aria-disabled={!!busy} onClick={create}>{busy === "save" ? "Saving" : "Save"}</Button>}
      <Button aria-disabled={!!busy} onClick={() => work("png", async () => save(await png(t, p, at, scale), fileName(name, p, slides.length > 1 ? `${at + 1} ${slides[at]}` : undefined, scale)))}><Download aria-hidden />Download</Button>
      {canCopy && <Button aria-disabled={!!busy} onClick={() => work("copy", async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png(t, p, at, scale) })]); toast("Picture copied"); } catch { toast("Your browser blocked copying. Download it instead."); } })}><Copy aria-hidden />Copy</Button>}
      {slides.length > 1 && <Button aria-disabled={!!busy} onClick={() => pack([p.format])}><Layers aria-hidden />All {slides.length} slides</Button>}
      <Button aria-disabled={!!busy} onClick={() => pack(Object.keys(FORMATS) as Format[])}><Layers aria-hidden />{busy === "zip" ? "Packing" : "Every size"}</Button>
    </>}>
    <div className="a-edit">
      <div className="a-view">
        <Art t={t} p={p} slide={at} />
        {slides.length > 1 && <div className="row a-slides"><Button icon sm aria-label="Slide before" disabled={!at} onClick={() => setSlide(at - 1)}><ArrowLeft /></Button><span className="num" role="status">{slides[at]}, {at + 1} of {slides.length}</span><Button icon sm aria-label="Slide after" disabled={at === slides.length - 1} onClick={() => setSlide(at + 1)}><ArrowRight /></Button></div>}
        <p className="soft small">{360 * 3 * scale} × {FORMATS[p.format].h * 3 * scale} pixels. {FORMATS[p.format].use}.</p>
      </div>
      <div className="stack a-form">
        {old && old.v !== e.v && state === "" && <div className="notice"><div className="grow">The saved picture says {old.v}, from {full(rec!.params.drawn as string)}. Today it’s {e.v}.</div><Button sm onClick={() => { dirty.current = true; keep(); }}>Update it</Button></div>}
        {flags.map((f) => <div key={f.text} className="notice bad" role="alert"><div>{f.text}. Reword it before this goes out.</div></div>)}
        {t.fields.map((k) => <Input key={k} k={k} t={t} p={p} change={change} />)}
        <div className="field"><span id="a-theme">Colour</span><div className="a-themes" role="group" aria-labelledby="a-theme">{THEME_NAMES.map((n) => <button key={n} type="button" aria-label={THEMES[n].name} title={THEMES[n].name} aria-pressed={n === p.theme} onClick={() => change({ theme: n })}><i style={{ background: THEMES[n].bg }}><i style={{ background: THEMES[n].pop }} /></i></button>)}</div></div>
        <div className="field"><span>Size</span><Segmented label="Size" value={p.format} options={Object.entries(FORMATS).map(([k, f]) => [k as Format, `${f.name} ${k}`] as const)} onChange={(format) => change({ format })} /><Check checked={big} onChange={setBig}>Download at double size, for print or a big screen</Check></div>
        {t.photo && <Behind t={t} p={p} change={change} assets={assets} fresh={!rec && !!query.get("photo")} />}
        <hr />
        {rec && <TextField label="Name" value={rec.name} onSave={(v) => v.trim() && edit("asset", rec.id, { name: v.trim() }).catch(say)} />}
        <Kept list={assets} collection={rec ? rec.collection : collection} content={rec ? rec.content_id : content} onCollection={(v) => (rec ? void edit("asset", rec.id, { collection: v }).catch(say) : setCollection(v))} onContent={(v) => (rec ? void edit("asset", rec.id, { content_id: v }).catch(say) : setContent(v))} />
        {!rec && touched.current && <Button kind="plain" onClick={() => { touched.current = false; store.set(draftKey(t), null); set(clean({}, t.start)); }}>Start over</Button>}
      </div>
    </div>
  </Sheet>;
}
const Text = ({ label, value, max, onChange, multiline, hint }: { label: string; value: string; max: number; onChange: (v: string) => void; multiline?: boolean; hint?: ReactNode }) => <Field label={label} hint={[...value].length > max * 0.8 ? `${[...value].length} of ${max}` : hint}>{multiline ? <textarea className="input" rows={2} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} /> : <input className="input" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>;
/** A number box that lets you clear it while typing */
function Num({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  const [v, set] = useState(String(value));
  useEffect(() => { if (Number(v || 0) !== value) set(String(value)); }, [value]);
  return <Field label={label}><input className="input num" inputMode="numeric" value={v} onChange={(e) => { const x = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""), n = Math.min(max, Number(x)); set(x === "" ? "" : String(n)); onChange(n); }} onBlur={() => v === "" && set(String(value))} /></Field>;
}
function Input({ k, t, p, change }: { k: Key; t: Template; p: Params; change: (x: Partial<Params>) => void }) {
  const label = t.names?.[k] ?? LABELS[k];
  if (k === "label" || k === "join" || k === "top") return <Text label={label} value={p[k]} max={LIMIT[k]} onChange={(v) => change({ [k]: v })} />;
  if (k === "title" || k === "note") return <Text label={label} value={p[k]} max={LIMIT[k]} multiline={k === "title"} onChange={(v) => change({ [k]: v })} />;
  if (k === "day") return <Field label={label}><input className="input" type="date" value={p.start ?? ""} onChange={(e) => isDay(e.target.value) && change({ start: e.target.value })} /></Field>;
  if (k === "total") return <Num label={label} value={p.total} max={1000} onChange={(total) => change({ total })} />;
  if (k === "versus") return <>{(["a", "b"] as const).map((x) => <div key={x} className="a-two"><Num label={x === "a" ? "First amount" : "Second amount"} value={p[x]} max={1e9} onChange={(v) => change({ [x]: v })} /><Text label="Its words" value={p[`${x}_label`]} max={60} onChange={(v) => change({ [`${x}_label`]: v })} /></div>)}</>;
  if (k === "count") return <div className="field"><span>{label}</span><Segmented label="Where the number comes from" value={p.start ? "date" : "typed"} options={[["date", "Count from a date"], ["typed", "Type it"]]} onChange={(v) => change(v === "date" ? { start: entry(p).start } : { start: null, number: entry(p).n })} />
    <div className="a-two">{p.start ? <Field label="Started" hint={`${entry(p).v} ${entry(p).word} today`}><input className="input" type="date" max={today()} value={p.start} onChange={(e) => isDay(e.target.value) && change({ start: e.target.value })} /></Field> : <Num label="How many" value={p.number} max={LIMIT.number} onChange={(number) => change({ number })} />}<Select label="Counted in" value={p.unit} options={UNITS.map((u) => [u, u[0]!.toUpperCase() + u.slice(1) + "s"] as const)} onChange={(unit) => change({ unit })} /></div></div>;
  const long = t.id === "carousel", most = long ? 8 : 5, put = (i: number, x: Partial<Params["points"][number]>) => change({ points: p.points.map((q, j) => (j === i ? { ...q, ...x } : q)) });
  return <div className="field"><span>{label}</span>{p.points.map((q, i) => <div key={i} className={long ? "a-point long" : "a-point"}>
    {long && <Text label="Number" value={q.n} max={10} onChange={(n) => put(i, { n })} />}<Text label={long ? `Slide ${i + 1}` : `Line ${i + 1}`} value={q.title} max={LIMIT.point} onChange={(title) => put(i, { title })} />
    <Button icon kind="plain" aria-label={`Remove ${long ? "slide" : "line"} ${i + 1}`} disabled={p.points.length < 2} onClick={() => change({ points: p.points.filter((_, j) => j !== i) })}><X /></Button>
    {long && <Text label="More about it" value={q.text} max={LIMIT.text} onChange={(text) => put(i, { text })} />}</div>)}
    {p.points.length < most && <div><Button sm onClick={() => change({ points: [...p.points, { n: "", title: "", text: "" }] })}><Plus aria-hidden />Add a {long ? "slide" : "line"}</Button></div>}</div>;
}
/** A photo behind the card, and enough shade to read the words on it */
function Behind({ t, p, change, assets, fresh }: { t: Template; p: Params; change: (x: Partial<Params>) => void; assets: Asset[]; /** The photo came with the link, so shade it once */ fresh: boolean }) {
  const first = useRef(fresh), photos = assets.filter((a) => a.kind === "image" && a.file), [need, setNeed] = useState<number | null>(null), href = p.photo?.href, shade = shadeOf(THEMES[p.theme]);
  useEffect(() => { let live = true; setNeed(null); if (href) shadeNeeded(href, shade).then((n) => { if (!live) return; setNeed(n); if (first.current && p.shade < n) change({ shade: n }); first.current = false; }, () => {}); return () => { live = false; }; }, [href, shade]);
  const choose = async (a: Asset) => { const photo = { file: a.file, href: src(a.file), w: a.width || 1080, h: a.height || 1080 }; change({ photo }); try { change({ photo, shade: Math.max(0.2, await shadeNeeded(src(a.file), shade)) }); } catch {} };
  return <div className="field"><span>Photo behind it</span>
    <div className="a-picks"><button type="button" aria-pressed={!p.photo} onClick={() => change({ photo: null })}><X aria-hidden />None</button>{photos.map((a) => <button key={a.id} type="button" aria-label={a.name} title={a.name} aria-pressed={p.photo?.file === a.file} onClick={() => choose(a)}><img src={src(a.file)} alt="" loading="lazy" /></button>)}
      <PickFile onFile={async (f) => { const a = await addPhoto(f); await choose(a); }}><Upload aria-hidden />Upload</PickFile></div>
    {p.photo && <><div className="a-two"><Field label={`Shade, ${Math.round(p.shade * 100)}%`}><input type="range" min={0} max={90} value={Math.round(p.shade * 100)} onChange={(e) => change({ shade: Number(e.target.value) / 100 })} /></Field><Field label="Which part shows"><input type="range" min={0} max={100} value={Math.round(p.focus * 100)} onChange={(e) => change({ focus: Number(e.target.value) / 100 })} /></Field></div>
      {placed(t) && <Segmented label="Where the words go" value={p.place} options={[["top", "Words at the top"], ["all", "Words all over"]]} onChange={(place) => change({ place })} />}
      {need !== null && p.shade < need - 0.02 && <div className="notice warn"><div className="grow">White words are hard to read on this photo’s bright parts.</div><Button sm onClick={() => change({ shade: need })}>Shade it to {Math.ceil(need * 100)}%</Button></div>}</>}
  </div>;
}

// ── Photos ──
const addPhoto = async (f: File, more: Partial<Asset> = {}) => add("asset", { name: f.name.replace(/\.\w+$/, "").slice(0, 120) || "Photo", kind: "image", provider: "Uploaded", ...more, ...(await upload(f, f.name)) });
function PickFile({ onFile, children, className = "" }: { onFile: (f: File) => Promise<unknown>; children: ReactNode; className?: string }) {
  const [busy, set] = useState(false), [over, setOver] = useState(false), take = async (f?: File | null) => { if (!f || busy) return; set(true); try { await onFile(f); } catch (e) { say(e); } finally { set(false); } };
  return <label className={`a-file ${className}`} data-over={over} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}>{busy ? "Uploading" : children}<input className="vh" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void take(f); }} /></label>;
}
const RATIOS = [["1:1", "Square"], ["4:5", "Portrait"], ["9:16", "Story"], ["16:9", "Wide"]] as const;
type Draft = { brief: string; ratio: (typeof RATIOS)[number][0]; prompt: string; alt: string };
const PICTURE = "growth.cards.picture";
function MakePicture() {
  const status = useGet<{ images: { ready: boolean; provider: string | null; how: string }; ai: { ready: boolean; how: string } }>("/status"), { query } = useRoute(), content_id = query.get("content");
  const [d, set] = useState<Draft>(() => ({ brief: "", ratio: "4:5", prompt: "", alt: "", ...store.get(PICTURE) })), put = (x: Partial<Draft>) => set((o) => { const n = { ...o, ...x }; store.set(PICTURE, n); return n; });
  const job = useJob("image_prompt", (o) => { if (o?.prompt) put({ prompt: o.prompt, alt: o.alt ?? "" }); }), [making, setMaking] = useState(false), [error, setError] = useState<string | null>(null);
  const done = (a: Asset) => { put({ brief: "", prompt: "", alt: "" }); go(here("/" + a.id), true); toast("Saved to your pictures"); };
  const make = async () => {
    setMaking(true); setError(null);
    try { let a = await api<Asset>("/images", "POST", { prompt: d.prompt, ratio: d.ratio, name: d.brief.slice(0, 80) }); await refresh("/r/asset"); if (d.alt || content_id) a = await edit("asset", a.id, { params: { alt: d.alt }, content_id }); done(a); }
    catch (e) { setError((e as Error).message); } finally { setMaking(false); }
  };
  const up = async (f: File) => done(await addPhoto(f, { prompt: d.prompt, params: d.alt ? { alt: d.alt } : {}, content_id, ...(d.brief ? { name: d.brief.slice(0, 80) } : {}) })), im = status.data?.images, ai = status.data?.ai;
  return <Sheet title="Add a photo" onClose={home}><div className="stack loose">
    <PickFile className="big-drop" onFile={up}><Upload aria-hidden /><b>Choose a picture, or drop one here</b><span className="soft">PNG, JPEG or WebP, up to 25 MB</span></PickFile>
    <section className="stack"><h2>Or describe one</h2>
      <Field label="What should it show?"><textarea className="input" rows={3} maxLength={4000} value={d.brief} placeholder="A tired toothbrush in a glass, on a shelf that’s otherwise spotless" onChange={(e) => put({ brief: e.target.value })} /></Field>
      <div className="field"><span>Shape</span><Segmented label="Shape" value={d.ratio} options={RATIOS} onChange={(ratio) => put({ ratio })} /></div>
      {ai && !ai.ready ? <p className="soft">Writing with AI isn’t set up. Write the prompt yourself, or <Link to="/settings">connect it</Link>.</p> : <div><AIButton kind={d.prompt ? undefined : "main"} disabled={!d.brief.trim() || job.running} onClick={() => job.start("image_prompt", { brief: d.brief, ratio: d.ratio })}>{d.prompt ? "Write it again" : "Write the prompt"}</AIButton></div>}
      <Working job={job} label="Writing the prompt" after="It’ll be here when you’re back." />
      <Field label="Prompt" hint="What the image service is told. Change anything."><textarea className="input" rows={5} maxLength={4000} value={d.prompt} onChange={(e) => put({ prompt: e.target.value })} /></Field>
      {error && <Problem>{error}</Problem>}
      {!status.data ? (status.error ? <Problem retry={status.reload}>{status.error}</Problem> : <Bones n={1} h={60} />) : im!.ready
        ? making ? <div className="notice working" role="status"><Eyes /><div className="grow"><b>Making the picture</b><div className="soft small">This can take a minute or two.</div></div></div> : <div><Button kind="main" disabled={d.prompt.trim().length < 3} onClick={make}>Make the picture</Button></div>
        : <div className="notice a-setup"><ImagePlus aria-hidden /><div className="grow stack tight"><b>No image service is connected</b><span className="soft">Copy the prompt into any image tool, then upload what you get above. It’s saved with its prompt. Or connect a service and make pictures here.</span><div className="row wrap"><Button sm disabled={!d.prompt.trim()} onClick={() => copy(d.prompt, "Prompt copied")}><Copy aria-hidden />Copy the prompt</Button><Link className="btn sm" to="/settings">Connect one</Link></div></div></div>}
    </section>
  </div></Sheet>;
}
function Photo({ a }: { a: Asset }) {
  const [bad, setBad] = useState(false), all = useList("asset").data ?? [], alt = typeof a.params.alt === "string" ? a.params.alt : "";
  return <Sheet wide title={a.name} onClose={home} actions={<Button icon kind="danger" aria-label="Delete" onClick={() => void drop("asset", a.id, "Picture deleted").then(home)}><Trash2 /></Button>}
    foot={!!a.file && !bad && <>{a.kind === "image" && <Button kind="main" onClick={() => { store.set(draftKey(find("look")!), null); go(here("/new", { t: "look", photo: a.id })); }}>Put a counter on it</Button>}<a className="btn" href={src(a.file)} download={`${a.name.slice(0, 60)}.${a.file.split(".").at(-1)}`}><Download aria-hidden />Download</a></>}>
    <div className="a-edit"><div className="a-view">{a.file && !bad ? <img className="a-full" src={src(a.file)} alt={alt || a.name} onError={() => setBad(true)} /> : <Problem>The file for this picture is missing.</Problem>}{a.width > 0 && <p className="soft small">{a.width} × {a.height} pixels. {a.provider === "Uploaded" ? "Uploaded" : a.provider && `Made with ${a.provider}`}</p>}</div>
      <div className="stack a-form"><TextField label="Name" value={a.name} onSave={(v) => v.trim() && edit("asset", a.id, { name: v.trim() }).catch(say)} /><TextField label="Description, for people who can’t see it" multiline value={alt} onSave={(v) => edit("asset", a.id, { params: { ...a.params, alt: v } }).catch(say)} />
        <Kept list={all} collection={a.collection} content={a.content_id} onCollection={(collection) => void edit("asset", a.id, { collection }).catch(say)} onContent={(content_id) => void edit("asset", a.id, { content_id }).catch(say)} />
        {a.prompt && <div className="field"><span>Prompt</span><p className="pre">{a.prompt}</p><div><CopyButton text={a.prompt} label="Copy the prompt" /></div></div>}</div></div>
  </Sheet>;
}
