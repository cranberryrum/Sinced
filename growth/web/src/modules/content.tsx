// The bank: every piece, by its words. Filters live in the address, so they survive a reload.
import { Plus, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PLATFORMS, TERRITORIES, type MetricRow, type Platform, type Rec, type Territory } from "../../../shared/schema.ts";
import { add, edit, say, useJob, useList } from "../api.ts";
import { plural, relative, today } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Empty, Field, Head, Problem, Segmented, Select, Sheet, StatusTag, statusLabel, toast, Working } from "../ui.tsx";
import { blanksIn, brief, dayOf, focusSoon, midway, pairs, PieceSheet, STATUSES, useViews, Views, withQuery, named, type Piece } from "./content-sheet.tsx";

const FILTERS = ["status", "platform", "territory", "campaign", "starred", "q"];
const ORDER = ["approved", "draft", "idea", "published", "parked"];
const GROUPS = { status: "By status", platform: "By platform", territory: "By territory", campaign: "By campaign" } as const;
type Group = keyof typeof GROUPS;
const KIND: Record<string, string> = { approved: "Ready to post", draft: "Drafts", idea: "Ideas", published: "Published", parked: "Parked" };

/** The page before this one, if it's one worth going back to */
function cameFrom() {
  const n = (window as { navigation?: { entries(): { url: string | null }[]; currentEntry: { index: number } | null } }).navigation, i = n?.currentEntry?.index ?? 0, url = i > 0 ? n!.entries()[i - 1]?.url : null;
  if (!url) return null;
  const u = new URL(url), page = u.pathname.split("/")[1]!;
  return u.origin === location.origin && ["", "calendar", "campaigns", "numbers", "advisor", "experiments", "strategy"].includes(page) ? u.pathname + u.search : null;
}

export default function Content() {
  const { parts, query } = useRoute(), { data, error, reload } = useList("content"), camps = useList("campaign").data ?? [], views = useViews();
  const open = parts[1], get = (k: string) => query.get(k) ?? "", group = (get("group") in GROUPS ? get("group") : "status") as Group, fresh = get("new").split(",").filter(Boolean);
  const [more, setMore] = useState(false);
  const set = (change: Record<string, string | null>, replace = false) => go(`/content${withQuery(query, change)}`, replace);
  // Opened from Today, the Calendar or another page: closing goes back there, not to a list they never saw
  const from = useRef<string | null>(open ? cameFrom() : null);
  useEffect(() => { if (!open) from.current = null; }, [open]);
  const close = () => { const back = from.current; if (!back) return go(`/content${withQuery(query, { shoot: null })}`); if (cameFrom() === back) history.back(); else go(back); };
  const job = useJob("content:new", ({ ids }: { ids: string[] }) => {
    // The brief is kept until it worked. A second one, typed since, stays
    try { if (localStorage.getItem(KEPT) === localStorage.getItem(SENT)) localStorage.removeItem(KEPT); localStorage.removeItem(SENT); } catch {}
    const show = () => (ids.length === 1 ? go(`/content/${ids[0]}${withQuery(query, { new: null, brief: null })}`) : go(`/content${withQuery(query, { new: ids.join(","), brief: null, shoot: null })}`));
    // Never pull someone out of a piece or a brief they're in the middle of
    if (open) toast(`${plural(ids.length, "draft")} ready`, { label: "See", do: show }); else show();
  });

  const text = get("q").trim().toLowerCase(), all = data ?? [];
  const hit = (c: Piece, skip = "") => (skip === "status" || !get("status") || c.status === get("status")) && (!get("platform") || c.platform === get("platform")) && (!get("territory") || c.territory === get("territory"))
    && (!get("campaign") || (get("campaign") === "none" ? !c.campaign_id : c.campaign_id === get("campaign"))) && (!get("starred") || c.starred)
    && (!text || text.split(/\s+/).every((w) => [c.title, c.hook, c.concept, c.caption, c.cta, ...c.beats.map((b) => b.say)].join(" ").toLowerCase().includes(w)));
  const shown = all.filter((c) => hit(c)), counts = Object.groupBy(all.filter((c) => hit(c, "status")), (c) => c.status), filtered = FILTERS.some((k) => query.has(k));
  const sections = useMemo(() => {
    // Nearest day first, then starred, then newest. Published reads backwards from today
    const sort = (a: Piece, b: Piece) => (a.status === "published" && b.status === "published" ? (dayOf(b) ?? "").localeCompare(dayOf(a) ?? "") : (dayOf(a) ?? "9").localeCompare(dayOf(b) ?? "9") || +b.starred - +a.starred || b.created_at.localeCompare(a.created_at));
    const of = Object.groupBy(shown, (c) => (group === "campaign" ? c.campaign_id ?? "" : c[group]));
    const names = group === "status" ? ORDER.map((k) => [k, KIND[k]!]) : group === "platform" ? pairs(PLATFORMS) : group === "territory" ? pairs(TERRITORIES) : [...camps.map((x) => [x.id, x.name]), ["", "No campaign"]];
    const left = shown.filter((c) => !names.some(([k]) => k === (group === "campaign" ? c.campaign_id ?? "" : c[group])));
    return [...names.map(([k, name]) => ({ name: name!, items: (of[k!] ?? []).sort(sort) })), { name: "Campaign deleted", items: left }].filter((s) => s.items.length);
  }, [data, camps, query.toString()]);
  const justMade = fresh.map((id) => all.find((c) => c.id === id)).filter((c): c is Piece => !!c);

  const card = (c: Piece) => <Card key={c.id} c={c} to={`/content/${c.id}${withQuery(query)}`} row={views(c.id)} fresh={fresh.includes(c.id)} hideStatus={group === "status"} />;
  const pick = (k: string, label: string, options: readonly (readonly [string, string])[]) => <select className={`input ${get(k) ? "on" : ""}`} aria-label={label} value={get(k)} onChange={(e) => set({ [k]: e.target.value || null })}><option value="">{label}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
  const used = ["platform", "territory", "campaign", "starred", "group"].filter((k) => query.has(k)).length;
  const blank = async () => { try { const c = await add("content", { title: "Untitled", platform: (get("platform") || "reel") as Platform, territory: (get("territory") || "relatable") as Territory, campaign_id: get("campaign") && get("campaign") !== "none" ? get("campaign") : null, beats: [{ label: "", say: "", show: "", act: "" }] }); go(`/content/${c.id}${withQuery(query)}`); } catch (e) { say(e); } };
  const clear = () => { set(Object.fromEntries(FILTERS.map((k) => [k, null]))); focusSoon(".c-filters .seg button"); };
  const writeNew = `/content/new${withQuery(query)}`;

  return <>
    <Head title="Content" actions={<><Button onClick={blank}>Start blank</Button><AIButton kind="main" onClick={() => go(writeNew)}>Write new</AIButton></>}>{data ? all.length ? `${plural(all.length, "piece")} in the bank. Pick one, make it yours, post it.` : "Everything you might post, from a loose idea to a post with numbers." : ""}</Head>
    <div className="stack" style={{ marginBottom: job.running || job.error ? 20 : 0 }}><Working job={job} label="Writing new pieces" /></div>
    {error && !data ? <Problem retry={reload}>{error}</Problem> : !data ? <Bones n={3} h={160} /> : !all.length ? <div className="card"><Empty title="The bank is empty" action={<div className="row wrap"><AIButton kind="main" onClick={() => go(writeNew)}>Write new</AIButton><Button onClick={blank}>Start blank</Button></div>}>Say what you have in mind and get finished drafts, or write one yourself.</Empty></div> : <>
      <div className="c-filters">
        <Segmented label="Status" value={get("status")} options={[["", <>All<span className="num">{all.filter((c) => hit(c, "status")).length}</span></>], ...STATUSES.map((s) => [s, <>{statusLabel(s)}<span className="num">{counts[s]?.length ?? 0}</span></>] as const)]} onChange={(status) => set({ status: status || null })} />
        <div className={`c-picks ${more ? "open" : ""}`}>
          <label className="c-find"><span className="vh">Search the words</span><Search aria-hidden /><input className="input" type="search" placeholder="Search the words" value={get("q")} onChange={(e) => set({ q: e.target.value || null }, true)} /></label>
          <Button className="c-toggle" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal aria-hidden />{more ? "Fewer filters" : used ? `Filters, ${used} on` : "Filters"}</Button>
          {pick("platform", "Every platform", pairs(PLATFORMS))}{pick("territory", "Every territory", pairs(TERRITORIES))}{pick("campaign", "Every campaign", [...camps.map((x) => [x.id, x.name] as const), ["none", "No campaign"]])}
          <Button aria-pressed={!!get("starred")} onClick={() => set({ starred: get("starred") ? null : "1" })}><Star aria-hidden />Starred</Button>
          <select className="input" aria-label="Group" value={group} onChange={(e) => set({ group: e.target.value === "status" ? null : e.target.value })}>{pairs(GROUPS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          {filtered && <Button kind="plain" onClick={clear}><X aria-hidden />Clear</Button>}
        </div>
      </div>
      <div className="stack" style={{ gap: 36 }}>
        {justMade.length > 0 && <section className="c-group"><h2>Just written<span>{plural(justMade.length, "draft")}</span><Button sm kind="plain" onClick={() => { set({ new: null }); focusSoon(".c-filters .seg button"); }}>Done looking</Button></h2><div className="c-cards">{justMade.map(card)}</div></section>}
        {sections.map((s) => { const items = s.items.filter((c) => !fresh.includes(c.id)); return items.length > 0 && <section className="c-group" key={s.name}><h2>{s.name}<span className="num">{items.length}</span></h2><div className="c-cards">{items.map(card)}</div></section>; })}
        {!shown.length && <div className="card"><Empty title="Nothing matches" action={<div className="row wrap"><Button onClick={clear}>Clear the filters</Button><AIButton onClick={() => go(writeNew)}>Write one like this</AIButton></div>}>{text ? `No piece says “${get("q")}”${FILTERS.some((k) => k !== "q" && query.has(k)) ? " with these filters on" : ""}.` : "No piece fits all of these filters at once."}</Empty></div>}
      </div>
    </>}
    {open === "new" ? <WriteNew camps={camps} query={query} busy={job.running} onClose={close} start={async (o) => { go(`/content${withQuery(query, { brief: null })}`, true); try { localStorage.setItem(SENT, o.brief); } catch {} await job.start("content", o); }} />
      : open && <PieceSheet id={open} base="/content" query={query} onClose={close} />}
  </>;
}

function Card({ c, to, row, fresh, hideStatus }: { c: Piece; to: string; row?: MetricRow; fresh: boolean; hideStatus: boolean }) {
  const day = dayOf(c), late = c.status !== "published" && !!day && day < today(), holes = c.status === "published" ? 0 : blanksIn(c).length, next = c.hook ? c.concept || c.beats[0]?.say || c.caption : c.concept || "No words yet";
  return <article className={`card c-card ${fresh ? "new" : ""}`}><Link to={to}>{named(c)}</Link><p>{next}</p>
    <button className="c-star" aria-label={`Star “${named(c)}”`} aria-pressed={c.starred} onClick={() => edit("content", c.id, { starred: !c.starred }).catch(say)}><Star aria-hidden /></button>
    <footer>{!hideStatus && <StatusTag status={c.status} />}<span className="chip">{brief(c.platform)}</span><span>{TERRITORIES[c.territory]}</span>{holes > 0 && <span className="c-holes">{plural(holes, "blank")} to fill in</span>}{day && <time dateTime={day} className={late ? "late" : ""}>{late ? `Was due ${midway(day)}` : relative(day)}</time>}{row && <Views row={row} />}</footer>
  </article>;
}

// ── Ask for new pieces ──
const KEPT = "growth.brief", SENT = "growth.brief.sent";
function WriteNew({ camps, query, busy, onClose, start }: { camps: Rec<"campaign">[]; query: URLSearchParams; busy: boolean; onClose: () => void; start: (o: { brief: string } & Record<string, unknown>) => void }) {
  const live = camps.find((c) => c.status === "live")?.id, asked = query.get("campaign");
  const [platform, setPlatform] = useState<Platform>(() => { const p = query.get("platform") ?? ""; return p in PLATFORMS ? (p as Platform) : "reel"; }), [territory, setTerritory] = useState(() => { const t = query.get("territory") ?? ""; return t in TERRITORIES ? t : ""; });
  const [campaign, setCampaign] = useState<string | null>(null), [count, setCount] = useState("2"), [text, setText] = useState(() => { try { return query.get("brief") ?? localStorage.getItem(KEPT) ?? ""; } catch { return ""; } });
  useEffect(() => { try { if (text) localStorage.setItem(KEPT, text); else localStorage.removeItem(KEPT); } catch {} }, [text]);
  const chosen = campaign ?? (asked === "none" ? "" : asked ?? live ?? "");
  return <Sheet title="Write new" onClose={onClose} foot={<><AIButton kind="main" type="submit" form="c-new" disabled={busy}>Write {count === "1" ? "one draft" : `${count} drafts`}</AIButton><p className="soft small grow" style={{ alignSelf: "center" }}>{busy ? "Something is already being written. Wait for it to finish." : "Takes a minute or two. Nothing is posted: they arrive as drafts."}</p></>}>
    <form id="c-new" className="stack loose" onSubmit={(e) => { e.preventDefault(); start({ platform, territory: territory || null, campaign_id: chosen || null, brief: text.trim(), count: Number(count) }); }}>
      <Field label="What’s it about? Leave it empty to be surprised" hint="A moment, a feeling, a joke, something you saw. Rough is fine."><textarea className="input c-brief" rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="People who say they “just” moved in, and it’s been three years" /></Field>
      <Select label="Platform" value={platform} options={pairs(PLATFORMS)} onChange={setPlatform} />
      <Select label="Territory: the kind of idea" value={territory} options={[["", "Whatever suits the idea"], ...pairs(TERRITORIES)]} onChange={setTerritory} />
      <Select label="Campaign" value={chosen} options={[["", "None"], ...camps.map((x) => [x.id, x.name] as const)]} onChange={setCampaign} />
      <div className="field"><span>How many</span><div><Segmented label="How many" value={count} options={["1", "2", "3", "4"].map((n) => [n, n] as const)} onChange={setCount} /></div></div>
    </form>
  </Sheet>;
}
