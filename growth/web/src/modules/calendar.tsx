// When things go out. Move by dragging, or by the button on each piece. Three a week is plenty, so gaps are fine.
import { CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, Inbox, Megaphone, Plus, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { PLATFORMS, type MetricRow, type Rec } from "../../../shared/schema.ts";
import { api, edit, say, useList } from "../api.ts";
import { addDays, daysBetween, plural, relative, short, today, withDay } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { Bones, Button, Check, Empty, Field, Head, Problem, Segmented, Select, Sheet, StatusTag, statusLabel, toast } from "../ui.tsx";
import { brief, DateField, blanksIn, dayOf, focusSoon, pairs, PieceSheet, place, STATUSES, useViews, Views, withQuery, named, type Piece } from "./content-sheet.tsx";
import "./calendar.css";

type View = "month" | "week" | "agenda";
const phone = matchMedia("(max-width: 860px)");
const tight = matchMedia("(max-width: 1000px)"), wide = matchMedia("(min-width: 1181px)");
const useMedia = (m: MediaQueryList) => useSyncExternalStore((f) => { m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => m.matches);
const monday = (d: string) => addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], open = (c: Piece) => c.status !== "published" && c.status !== "parked";
const DOT: Record<string, string> = { idea: "var(--quiet)", draft: "var(--orange)", approved: "var(--blue)", published: "var(--green)", parked: "var(--outline)" };
const RHYTHM = 3; // docs/GROWTH_STRATEGY.md: three good videos a week, Tuesday, Thursday and Sunday

export default function Calendar() {
  const { parts, query } = useRoute(), small = useMedia(phone), narrow = useMedia(tight), roomy = useMedia(wide), { data, error, reload } = useList("content"), camps = useList("campaign").data ?? [], views = useViews();
  const get = (k: string) => query.get(k) ?? "", t = today(), at = /^\d{4}-\d\d-\d\d$/.test(get("on")) ? get("on") : t;
  const view: View = (["month", "week", "agenda"] as const).find((v) => v === get("view")) ?? (small ? "agenda" : "month");
  const set = (change: Record<string, string | null>, replace = false) => go(`/calendar${withQuery(query, change)}`, replace);
  const [moving, setMoving] = useState<Piece | null>(null), [tray, setTray] = useState<string | true | null>(null), [filling, setFilling] = useState(false), [added, setAdded] = useState<{ id: string; day: string }[]>([]), [over, setOver] = useState<string | null>(null), dragged = useRef<Piece | null>(null);

  const fits = (c: Piece) => (!get("platform") || c.platform === get("platform")) && (!get("campaign") || c.campaign_id === get("campaign"));
  const all = (data ?? []).filter(fits), shown = all.filter((c) => dayOf(c) && (get("status") ? c.status === get("status") : c.status !== "parked"));
  const loose = all.filter((c) => open(c) && !c.scheduled_for && (!get("status") || c.status === get("status"))).sort((a, b) => ["approved", "draft", "idea"].indexOf(a.status) - ["approved", "draft", "idea"].indexOf(b.status) || +b.starred - +a.starred);
  const byDay = useMemo(() => Object.groupBy(shown, (c) => dayOf(c)!), [data, query.toString()]);
  const on = (d: string) => byDay[d] ?? [], filtered = ["platform", "status", "campaign"].some((k) => query.has(k));

  // Always from this week on, never opening on days already gone. Moving on keeps one week in view
  const first = view === "agenda" && get("on") ? at : monday(at), weeks = view === "month" ? 5 : 1, last = addDays(first, view === "agenda" ? 27 : weeks * 7 - 1);
  const step = (n: number) => set({ on: addDays(first, n * (view === "week" ? 7 : 28)) });
  const name = `${short(first)} to ${short(last)}`;
  const late = (data ?? []).filter((c) => fits(c) && open(c) && c.scheduled_for && c.scheduled_for < t && (!get("status") || c.status === get("status"))).sort((a, b) => a.scheduled_for!.localeCompare(b.scheduled_for!));

  const before = late.filter((c) => c.scheduled_for! < first);

  // Dragging is a shortcut. The button on each piece and the date in its sheet do the same
  const drag = (c: Piece) => c.status === "published" ? {} : { draggable: true, onDragStart: (e: DragEvent) => { dragged.current = c; e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; }, onDragEnd: () => { dragged.current = null; setOver(null); } };
  const drop = (day: string | null) => ({ onDragOver: (e: DragEvent) => { if (!dragged.current) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== (day ?? "tray")) setOver(day ?? "tray"); }, onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }, onDrop: (e: DragEvent) => { e.preventDefault(); if (dragged.current) void place(dragged.current, day); dragged.current = null; setOver(null); } });
  const to = (c: Piece) => `/calendar/${c.id}${withQuery(query)}`;
  const item = (c: Piece, big = false) => <Item key={c.id} c={c} to={to(c)} big={big} fresh={added.some((a) => a.id === c.id)} row={views(c.id)} camp={camps.find((x) => x.id === c.campaign_id)?.name} drag={drag(c)} move={() => setMoving(c)} />;
  const dayButton = (d: string, label: ReactNode) => <button className={`k-day ${d === t ? "today" : ""}`} aria-label={narrow && view === "month" ? `See ${withDay(d)}, ${plural(on(d).length, "piece")}` : `Add a piece on ${withDay(d)}`} aria-current={d === t ? "date" : undefined} onClick={() => (narrow && view === "month" ? set({ view: "agenda", on: d }) : setTray(d))}><span>{label}</span></button>;
  // A moved piece is a new thing on the page, or out of sight. Keep the keyboard with it, or by the dates
  const landed = (id: string) => focusSoon(`.k-main [data-piece="${CSS.escape(id)}"] a`, `.k-tray [data-piece="${CSS.escape(id)}"] a`, ".k-when h2");
  const undoFill = async () => { const was = added; setAdded([]); focusSoon(".k-when h2"); try { for (const a of was) { const c = data?.find((x) => x.id === a.id); if (c && c.scheduled_for === a.day && open(c)) await edit("content", a.id, { scheduled_for: null }); } toast("Taken off again"); } catch (e) { say(e); } };
  const pick = (k: string, label: string, options: readonly (readonly [string, string])[]) => <select className={`input ${get(k) ? "on" : ""}`} aria-label={label} value={get(k)} onChange={(e) => set({ [k]: e.target.value || null })}><option value="">{get(k) ? `Any ${label.toLowerCase()}` : label}</option>{options.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select>;

  const week = (from: string) => {
    const bars = camps.filter((x) => x.starts && x.status !== "parked" && x.status !== "idea" && (!get("campaign") || x.id === get("campaign")) && x.starts <= addDays(from, 6) && (x.ends ?? x.starts) >= from);
    return <div className="k-week" key={from}>
      {bars.map((x, i) => { const a = Math.max(0, daysBetween(from, x.starts!)), b = Math.min(6, daysBetween(from, x.ends ?? x.starts!)); return <Link key={x.id} to={`/campaigns/${x.id}`} className={`k-bar ${from !== first && x.starts! < from ? "on" : ""}`} title={`${x.name}, ${short(x.starts!)} to ${short(x.ends ?? x.starts!)}`} style={{ gridColumn: `${a + 1} / ${b + 2}`, gridRow: i + 1 }}><Megaphone aria-hidden /><span>{x.name}</span></Link>; })}
      {range(7).map((i) => { const d = addDays(from, i), out = d < t; return <section key={d} aria-label={withDay(d)} className={`k-cell ${out ? "out" : ""} ${over === d ? "over" : ""}`} style={{ gridRow: bars.length + 1, gridColumn: i + 1 }} {...drop(d)}>
        {dayButton(d, view === "week" ? <>{DAYS[i]} <b className="num">{+d.slice(8)}</b></> : <b className="num">{!small && (d === first || d.endsWith("-01")) ? short(d) : +d.slice(8)}</b>)}{on(d).map((c) => item(c, view === "week"))}</section>; })}
    </div>;
  };
  const planned = range(7).reduce((n, i) => n + on(addDays(first, i)).length, 0);

  return <>
    <Head title="Calendar" actions={<><Button className="k-open-tray" onClick={() => setTray(true)}><Inbox aria-hidden />No day yet<span className="num soft">{loose.length}</span></Button><Button kind="main" onClick={() => setFilling(true)}><CalendarPlus aria-hidden />Fill the gaps</Button></>}>Three good videos a week is the plan: Tuesday, Thursday and Sunday. Empty days are fine.</Head>
    {error && !data ? <Problem retry={reload}>{error}</Problem> : !data ? <Bones n={4} h={110} /> : <>
      <div className="k-tools">
        <div className="row k-when"><Button icon aria-label={`Previous ${view === "week" ? "week" : "four weeks"}`} onClick={() => step(-1)}><ChevronLeft /></Button><Button icon aria-label={`Next ${view === "week" ? "week" : "four weeks"}`} onClick={() => step(1)}><ChevronRight /></Button><h2 aria-live="polite" tabIndex={-1} style={{ outline: 0 }}>{name}</h2>{get("on") && !(view !== "agenda" && t >= first && t <= last) && <Button sm kind="plain" onClick={() => set({ on: null })}>Today</Button>}</div>
        <Segmented label="View" value={view} options={[["month", "Month"], ["week", "Week"], ["agenda", "Agenda"]]} onChange={(v) => set({ view: v })} />
        <div className="k-filters">{pick("platform", "Platform", pairs(PLATFORMS))}{pick("status", "Status", STATUSES.map((s) => [s, statusLabel(s)] as const))}{pick("campaign", "Campaign", camps.map((x) => [x.id, x.name] as const))}{filtered && <Button kind="plain" onClick={() => { set({ platform: null, status: null, campaign: null }); focusSoon(".k-filters select"); }}><X aria-hidden />Clear</Button>}</div>
      </div>
      {added.length > 0 && <div className="notice k-added" role="status"><CalendarPlus aria-hidden /><div className="grow">{plural(added.length, "piece")} added, outlined below.</div><Button sm onClick={undoFill}>Undo</Button><Button sm kind="plain" onClick={() => { setAdded([]); focusSoon(".k-when h2"); }}>Keep</Button></div>}
      {view !== "agenda" && before.length > 0 && first <= t && <button className="k-before" onClick={() => set({ view: "agenda", on: null })}>{plural(before.length, "piece")} from before {before.length === 1 ? "is" : "are"} still waiting. See {before.length === 1 ? "it" : "them"}</button>}
      <div className="k-layout">
        <div className="k-main">
          {view === "agenda" ? <Agenda from={first} days={28} on={on} late={before} item={(c) => item(c, true)} add={setTray} pinned={get("on")} filtered={filtered} />
            : <div className={`k-grid ${view}`}><div className="k-names" aria-hidden>{DAYS.map((d) => <span key={d}>{d}</span>)}</div>{range(weeks).map((i) => week(addDays(first, i * 7)))}</div>}
          {view === "week" && <p className="soft small" style={{ marginTop: 12 }}>{planned ? `${plural(planned, "piece")} this week.` : "Nothing this week."}{!small && " Drag to move, or use the button on a piece."}</p>}
        </div>
        {roomy && <aside className={`k-tray ${over === "tray" ? "over" : ""}`} aria-label="Pieces with no day" {...drop(null)}><div className="row between"><h2>No day yet</h2><span className="soft num">{loose.length}</span></div>
          <p className="soft small">Drag one onto a day, or drop one here to take it off.</p>
          {loose.length ? <div className="k-loose">{loose.map((c) => item(c))}</div> : <p className="soft">{filtered ? "Nothing fits these filters." : "Everything has a day."}</p>}</aside>}
      </div>
    </>}
    {moving && <Mover c={moving} after={() => landed(moving.id)} onClose={() => setMoving(null)} />}
    {tray && <Sheet title={tray === true ? "No day yet" : `Add to ${withDay(tray)}`} onClose={() => setTray(null)}>{loose.length ? <div className="k-pick">{loose.map((c) => <button key={c.id} onClick={() => { setTray(null); if (tray === true) setMoving(c); else void place(c, tray, () => landed(c.id)); }}><b>{named(c)}</b><span className="row wrap"><StatusTag status={c.status} /><span className="chip">{brief(c.platform)}</span></span></button>)}</div> : <Empty title="Nothing waiting" action={<Link className="btn" to="/content/new">Write something new</Link>}>{filtered ? "Nothing without a day fits the filters you have on." : "Every open piece already has a day."}</Empty>}</Sheet>}
    {filling && <Fill all={data ?? []} from={view !== "agenda" && first > t ? first : t} onClose={() => setFilling(false)} done={setAdded} />}
    {parts[1] && <PieceSheet id={parts[1]} base="/calendar" query={query} onClose={() => go(`/calendar${withQuery(query, { shoot: null })}`)} />}
  </>;
}

function Item({ c, to, big, fresh, row, camp, drag, move }: { c: Piece; to: string; big: boolean; fresh: boolean; row?: MetricRow; camp?: string; drag: object; move: () => void }) {
  const late = open(c) && !!c.scheduled_for && c.scheduled_for < today(), holes = blanksIn(c).length;
  return <article data-piece={c.id} className={`k-item ${big ? "big" : ""} ${fresh ? "fresh" : ""} ${c.status}`} {...drag}>
    <Link to={to} draggable={false} title={big ? undefined : named(c)}>{named(c)}</Link>
    <footer><span className="k-state"><i className="dot" style={{ background: DOT[c.status] }} />{statusLabel(c.status)}</span><span>{brief(c.platform)}</span>{open(c) && holes > 0 && <span className="k-late">{plural(holes, "blank")}</span>}{late && <span className="k-late">Not posted yet</span>}{big && camp && <span className="k-camp"><Megaphone aria-hidden />{camp}</span>}</footer>
    {row && <Views row={row} />}
    {c.status !== "published" && <button className="k-move" aria-label={`Move “${named(c)}”`} title="Move" onClick={move}><CalendarClock aria-hidden /></button>}
  </article>;
}

// ── A list by day. The only view a phone needs ──
function Agenda({ from, days, on, late, item, add, pinned, filtered }: { from: string; days: number; on: (d: string) => Piece[]; late: Piece[]; item: (c: Piece) => ReactNode; add: (d: string) => void; pinned: string; filtered: boolean }) {
  const t = today(), list = range(days).map((i) => addDays(from, i)).filter((d) => on(d).length || d === t || d === pinned), any = list.some((d) => on(d).length);
  return <div className="k-agenda">
    {late.length > 0 && <section className="k-block"><h3>Still waiting from before</h3><div className="k-items">{late.map((c) => <div key={c.id}>{item(c)}<span className="small soft">Was {withDay(c.scheduled_for!)}</span></div>)}</div></section>}
    {list.map((d, i) => { const w = monday(d), newWeek = !i || monday(list[i - 1]!) !== w, n = range(7).reduce((x, j) => { const y = addDays(w, j); return x + (y >= from && y <= addDays(from, days - 1) ? on(y).length : 0); }, 0);
      return <div key={d}>{newWeek && <h3 className="k-w">{w === monday(t) ? "This week" : w === addDays(monday(t), 7) ? "Next week" : `Week of ${short(w)}`}<span className="soft">{n ? plural(n, "piece") : ""}</span></h3>}
        <section className="k-block" aria-label={withDay(d)}><div className="k-date"><b className={d === t ? "today" : ""}>{withDay(d)}</b>{Math.abs(daysBetween(t, d)) < 7 && <span className="small soft">{relative(d)}</span>}<Button icon sm kind="plain" aria-label={`Add a piece on ${withDay(d)}`} onClick={() => add(d)}><Plus /></Button></div>
          <div className="k-items">{on(d).length ? on(d).map(item) : <p className="soft">Nothing planned.</p>}</div></section></div>; })}
    {!any && <div className="card"><Empty title="Nothing in these four weeks">{filtered ? "At least, nothing that fits the filters you have on." : "Fill the gaps to plan it in one go, or add a piece to a day."}</Empty></div>}
  </div>;
}

// ── A small box, used for moving by keyboard or thumb ──
function Mover({ c, onClose, after }: { c: Piece; onClose: () => void; after: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), t = today(), base = c.scheduled_for && c.scheduled_for > t ? c.scheduled_for : t;
  useLayoutEffect(() => { const d = ref.current!, from = document.activeElement as HTMLElement | null; d.showModal(); d.querySelector<HTMLElement>(".k-quick button")?.focus(); return () => { d.close(); from?.focus?.(); }; }, []);
  const go = (d: string | null) => { onClose(); void place(c, d, after); };
  const picks = [["Today", t], ["Tomorrow", addDays(t, 1)], ...(c.scheduled_for ? [["A day later", addDays(base, 1)], ["A week later", addDays(base, 7)]] : [["Next Monday", addDays(monday(t), 7)]])].filter(([, d], i, xs) => d !== c.scheduled_for && xs.findIndex((x) => x[1] === d) === i) as [string, string][];
  return <dialog ref={ref} className="k-mover" aria-labelledby="k-mover" onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}><div className="stack">
    <div className="row between top"><div><h2 id="k-mover">{c.scheduled_for ? "Move to" : "Give it a day"}</h2><p className="soft clip2">{named(c)}</p></div><Button icon kind="plain" aria-label="Close" onClick={onClose}><X /></Button></div>
    <div className="k-quick">{picks.map(([l, d]) => <Button key={l} onClick={() => go(d)}>{l}<span className="soft">{short(d)}</span></Button>)}</div>
    <PickDay value={c.scheduled_for ?? ""} go={go} />
    {c.scheduled_for && <Button kind="plain" onClick={() => go(null)}>Take off the calendar</Button>}
  </div></dialog>;
}
function PickDay({ value, go }: { value: string; go: (d: string) => void }) {
  const [v, set] = useState(value);
  return <form className="row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); if (v) go(v); }}><div className="grow"><Field label="Or any day"><input className="input" type="date" value={v} min="2020-01-01" max="2099-12-31" onChange={(e) => set(e.target.value)} /></Field></div><Button type="submit" kind="main" disabled={!v || v === value}>{value ? "Move" : "Add"}</Button></form>;
}

// ── Plan several weeks at once: look first, then save ──
function Fill({ all, from, onClose, done }: { all: Piece[]; from: string; onClose: () => void; done: (a: { id: string; day: string }[]) => void }) {
  const [start, setStart] = useState(from), [weeks, setWeeks] = useState("4"), [each, setEach] = useState(String(RHYTHM)), [plan, setPlan] = useState<{ c: Piece; day: string }[] | null>(null), [skip, setSkip] = useState<string[]>([]), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true; setError(null);
    api<{ id: string; scheduled_for: string }[]>("/plan", "POST", { from: start, days: Number(weeks) * 7, per_week: Number(each) }).then((p) => {
      if (!live) return;
      setPlan(p.flatMap((x) => { const c = all.find((y) => y.id === x.id); return c ? [{ c, day: x.scheduled_for }] : []; })); setSkip([]);
    }, (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [start, weeks, each, again]);
  const chosen = (plan ?? []).filter((p) => !skip.includes(p.c.id)), groups = Object.entries(Object.groupBy(plan ?? [], (p) => monday(p.day)));
  const save = async () => {
    setBusy(true); const made: { id: string; day: string }[] = [];
    try { for (const p of chosen) { await edit("content", p.c.id, { scheduled_for: p.day }); made.push({ id: p.c.id, day: p.day }); } } catch (e) { say(e); }
    // Whatever got saved can be undone, even if it stopped halfway
    done(made); onClose();
  };
  return <Sheet title="Fill the gaps" onClose={onClose} foot={<><Button kind="main" disabled={busy || !chosen.length} onClick={save}>{busy ? "Saving" : chosen.length ? `Put ${plural(chosen.length, "piece")} on the calendar` : "Nothing to add"}</Button><Button kind="plain" onClick={onClose}>Cancel</Button></>}>
    <div className="stack loose">
      <p className="soft">Picks from the bank: approved and starred first, avoiding the same kind of idea twice in a row. What’s already on the calendar stays put. Untick anything tied to another date.</p>
      <div className="k-fill"><DateField label="Starting" value={start} onSave={(v) => v && setStart(v)} /><Select label="For" value={weeks} options={[["1", "1 week"], ["2", "2 weeks"], ["4", "4 weeks"], ["8", "8 weeks"]]} onChange={setWeeks} /><Select label="Posts a week" value={each} options={range(7).map((i) => [String(i + 1), i + 1 === RHYTHM ? `${RHYTHM}, the plan` : String(i + 1)] as const)} onChange={setEach} /></div>
      {error ? <Problem retry={() => setAgain((n) => n + 1)}>{error}</Problem> : !plan ? <Bones n={4} h={56} /> : !plan.length ? <Empty title="No gaps to fill">{all.some((c) => open(c) && !c.scheduled_for) ? `These weeks already hold ${plural(Number(each), "post")} each, or what’s left belongs to a campaign on other dates.` : "Every open piece already has a day. Write something new first."}</Empty>
        : groups.map(([w, xs]) => <section key={w}><h3 style={{ marginBottom: 6 }}>Week of {short(w)}</h3>{xs!.map(({ c, day }) => <div className="k-row" key={c.id}><Check checked={!skip.includes(c.id)} onChange={(v) => setSkip(v ? skip.filter((x) => x !== c.id) : [...skip, c.id])}><time dateTime={day}>{withDay(day)}</time><b>{named(c)}</b></Check><span className="chip">{brief(c.platform)}</span><StatusTag status={c.status} /></div>)}</section>)}
    </div>
  </Sheet>;
}
