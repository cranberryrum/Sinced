// The App Store page: which words to be found by, what the page says, who sits
// next to it, and what people wrote. Scores are our guesses; ranks are looked up.
import { ArrowDown, ArrowUp, ArrowUpRight, Check as Tick, Copy, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { APP, lint, type Flag } from "../../../shared/facts.ts";
import { LIMITS, type Rec, type Source } from "../../../shared/schema.ts";
import { add, api, drop, edit, refresh, say, useGet, useJob, useList, undoRewrite, type Rewrite } from "../api.ts";
import { Series } from "../charts.tsx";
import { full, number, plural, relative, short, today } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Check, copy, CopyButton, Empty, EvidenceTag, Field, Head, Md, Problem, Select, Sheet, SourceTag, StatusTag, TextField, toast, Working } from "../ui.tsx";
import { useDraft } from "./strategy.tsx";
import "./store.css";

/** A form sent twice before the first one lands would make two of the same */
function useOnce() { const going = useRef(false); return (f: () => Promise<unknown>) => { if (going.current) return; going.current = true; void f().finally(() => { going.current = false; }); }; }

type Key = Rec<"keyword">; type Lst = Rec<"listing">; type Comp = Rec<"strategy">; type Rev = Rec<"review">;
const TABS = [["keywords", "Keywords"], ["listings", "Listings"], ["competitors", "Competitors"], ["reviews", "Reviews"]] as const;
const INTRO = {
  keywords: "Words people type into App Store search. The aim is to turn up for the ones that fit Sinced and aren’t already owned by giants.",
  listings: "The words and pictures on Sinced’s App Store page. Compare directions here, then paste the one you choose into App Store Connect.",
  competitors: "The apps people see next to Sinced, and what they do well.",
  reviews: "What people wrote after using it. The best source of words for the page.",
};

export default function Store() {
  const { parts, query } = useRoute(), tab = TABS.find(([t]) => t === parts[1])?.[0] ?? "keywords", id = parts[2];
  const q = query.size ? `?${query}` : "", close = () => go(`/store/${tab}${q}`);
  return <div className="s-page-wrap"><Head title="App Store" actions={<a className="btn" href={APP.url} target="_blank" rel="noreferrer">See the live page<ArrowUpRight aria-hidden /></a>}>{INTRO[tab]}</Head>
    <div className="s-tabs"><nav className="seg" aria-label="App Store">{TABS.map(([t, n]) => <Link key={t} to={`/store/${t}`} aria-current={t === tab ? "page" : undefined}>{n}</Link>)}</nav></div>
    {tab === "keywords" ? <Keywords id={id} close={close} /> : tab === "listings" ? <Listings id={id} close={close} /> : tab === "competitors" ? <Competitors id={id} close={close} /> : <Reviews id={id} close={close} />}
  </div>;
}

// ── Words ──
const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const FILLER = new Set(["with", "and", "the", "a", "it", "for", "of", "to", "in", "i", "my"]);
const PLACES = ["title", "subtitle", "keywords"] as const;
const one = (w: string) => w.replace(/s$/, ""), said = (ws: string[]) => ws.map((w) => `“${w}”`).join(", ");
/** Apple shows a page's title and subtitle to everyone, and its keyword field to nobody but the developer */
const hidden = (l: Lst) => l.status === "live" && !l.keywords.trim();
/** Apple reads single words across the title, subtitle and keywords, and joins them into phrases itself */
function find(term: string, l: Lst) {
  const f = PLACES.map((k) => [k, words(l[k])] as const), all = f.flatMap(([, ws]) => ws), need = words(term).filter((w) => !FILLER.has(w));
  // Apple often joins one and many, streak and streaks, but doesn't promise it. So "nearly" is said as nearly
  const got = new Map(need.map((w) => [w, all.includes(w) ? w : all.find((x) => w.length > 2 && one(x) === one(w)) ?? null]));
  return { got, missing: need.filter((w) => !got.get(w)), near: need.filter((w) => got.get(w) && got.get(w) !== w), places: f.filter(([, ws]) => need.some((w) => ws.includes(got.get(w)!))).map(([k]) => k as string) };
}
type Says = { text: string; full: boolean; title: string; worse?: boolean };
function says(term: string, l: Lst): Says {
  const { got, missing, near, places } = find(term, l);
  if (missing.length) return { full: false, text: `No ${said(missing)}${hidden(l) ? " in title or subtitle" : ""}`, title: hidden(l) ? "It could still be in the keyword field, which Apple doesn’t show to anyone else" : "Apple can’t match this search to the page without every word" };
  return { text: `In ${places.join(" and ")}${near.length ? `, as ${said(near.map((w) => got.get(w)!))}` : ""}`, full: !near.length, title: near.length ? "Apple usually treats one and many as the same word, but doesn’t promise it" : `Every word is there, in “${l.title}”` };
}
/** What shipping the draft would do for one search */
function shift(term: string, live: Lst, draft: Lst): Says {
  const a = find(term, live), b = find(term, draft), gains = a.missing.filter((w) => !b.missing.includes(w)), loses = b.missing.filter((w) => !a.missing.includes(w)), full = !b.missing.length;
  if (gains.length || loses.length) return { full, worse: loses.length > 0, text: [gains.length && `Adds ${said(gains.map((w) => b.got.get(w)!))}`, loses.length && `${gains.length ? "drops" : "Drops"} ${said(loses.map((w) => a.got.get(w)!))}`].filter(Boolean).join(", "),
    title: `${full ? "The draft would cover every word" : `The draft would still miss ${said(b.missing)}`}${gains.length && hidden(live) ? ". It may already be in the live keyword field, which nobody can check here" : ""}` };
  if (!full) return { text: `Still no ${said(b.missing)}`, full: false, title: "Neither page has it" };
  const turns = [...b.got].filter(([w, x]) => a.got.get(w) !== x).map(([w, x]) => `“${a.got.get(w)}” becomes “${x}”`);
  return turns.length ? { text: turns.join(", "), full: !b.near.length, title: b.near.length ? "A looser match than today" : "An exact match, where today’s is only close" } : { text: "Stays covered", full: true, title: `In ${b.places.join(" and ")}` };
}
const Said = ({ w }: { w: Says }) => <span className={`small ${w.full || w.worse ? "" : "soft"}`} title={w.title} style={{ fontWeight: w.full || w.worse ? 600 : 500, ...(w.worse && { color: "var(--red)" }) }}>{w.text}</span>;
const Pips = ({ n, what }: { n: number; what: string }) => <span className="s-pips" role="img" aria-label={`${what} ${n} of 5`} title={`${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</span>;
const LANG: Record<string, string> = { "en-US": "English, US store", "en-GB": "English, UK store", "ru-RU": "Russian, Russia store" };
const lang = (l: string) => LANG[l] ?? l;

// ── Keywords ──
type Sort = "priority" | "relevance" | "competition" | "rank" | "term";
function Keywords({ id, close }: { id?: string; close: () => void }) {
  const once = useOnce();
  const { data: keys, error, reload } = useList("keyword"), listings = useList("listing").data, { query } = useRoute(), [term, setTerm] = useState(""), [busy, setBusy] = useState<string | null>(null), [bad, setBad] = useState<string | null>(null);
  const sort = (query.get("sort") ?? "priority") as Sort, loc = query.get("lang") ?? "", set = (k: string, v: string) => { const q = new URLSearchParams(query); v ? q.set(k, v) : q.delete(k); go(`/store/keywords${q.size ? "?" + q : ""}`, true); };
  if (error && !keys) return <Problem retry={reload}>{error}</Problem>;
  if (!keys) return <Bones n={6} h={48} />;
  const live = listings?.find((l) => l.status === "live"), draft = listings?.find((l) => l.status === "chosen"), locales = [...new Set(keys.map((k) => k.locale))];
  const order: Record<Sort, (a: Key, b: Key) => number> = { priority: (a, b) => b.priority - a.priority || b.relevance - a.relevance || a.competition - b.competition, relevance: (a, b) => b.relevance - a.relevance, competition: (a, b) => a.competition - b.competition, rank: (a, b) => (a.rank ?? 999) - (b.rank ?? 999) || (a.rank_checked ? 0 : 1) - (b.rank_checked ? 0 : 1), term: (a, b) => a.term.localeCompare(b.term) };
  const shown = keys.filter((k) => !loc || k.locale === loc).sort(order[sort] ?? order.priority), open = keys.find((k) => k.id === id), tracked = shown.filter((k) => k.tracked);
  const rank = async (k: Key) => { setBad(null); setBusy(k.id); try { await api(`/keywords/${k.id}/rank`, "POST"); await refresh("/r/keyword"); return true; } catch (e) { setBad((e as Error).message); return false; } finally { setBusy(null); } };
  // Apple's search dislikes being hurried, so one at a time, and stop at the first refusal
  const rankAll = async () => { let n = 0; for (const k of tracked) { if (!(await rank(k))) return; n++; await new Promise((r) => setTimeout(r, 1500)); } toast(`Checked ${plural(n, "search", "searches")}`); };
  const make = async () => { const t = term.trim(); if (!t) return; const same = keys.find((k) => k.term.toLowerCase() === t.toLowerCase() && k.locale === (loc || "en-US")); if (same) { setTerm(""); return go(`/store/keywords/${same.id}${query.size ? "?" + query : ""}`); } try { const k = await add("keyword", { term: t, locale: loc || "en-US" }); setTerm(""); go(`/store/keywords/${k.id}${query.size ? "?" + query : ""}`); } catch (e) { say(e); } };
  const th = (s: Sort, name: string, hint: string, est?: boolean) => <th className={est ? "s-est" : ""} aria-sort={sort === s ? (s === "priority" || s === "relevance" ? "descending" : "ascending") : undefined}><button title={hint} onClick={() => set("sort", s === "priority" ? "" : s)}>{name}{sort === s && (s === "priority" || s === "relevance" ? " ↓" : " ↑")}</button></th>;
  const checked = keys.map((k) => k.rank_checked).filter((x): x is string => !!x).sort().at(-1);
  return <div className="stack" style={{ gap: 16 }}>
    <div className="s-tools"><form onSubmit={(e) => { e.preventDefault(); once(make); }}><input className="input" aria-label="Add a search" placeholder="Add a search, like “days sober”" value={term} onChange={(e) => setTerm(e.target.value)} /><Button type="submit" disabled={!term.trim()}><Plus aria-hidden />Add</Button></form>
      {locales.length > 1 && <Select hideLabel label="Language" value={loc} options={[["", "Every language"], ...locales.map((l) => [l, lang(l)] as const)]} onChange={(v) => set("lang", v)} />}
      <Button disabled={!!busy || !tracked.length} onClick={rankAll}><RefreshCw aria-hidden />{busy ? "Checking" : "Check every position"}</Button></div>
    {bad && <RankProblem text={bad} clear={() => setBad(null)} />}
    <section className="card">
      <p className="soft" style={{ maxWidth: "75ch", marginBottom: 12 }}>Fit, competition and priority are <b>our estimates</b>, not measured search volume. Apple doesn’t publish that. Position is real: looked up in Apple’s public search, or counted by you{checked ? `, last on ${short(checked.slice(0, 10))}` : ", and hasn’t been checked yet"}.{live && hidden(live) && <> The live page’s keyword field isn’t public, so only its title and subtitle are checked here. <Link to={`/store/listings/${live.id}`}>Paste it in</Link> from App Store Connect and this gets exact.</>}{!live && draft && " The page is checked against our draft, because nobody has written down what’s live."}</p>
      {shown.length ? <table className="s-keys"><thead><tr>{th("term", "Search", "The words people type")}{th("priority", "Priority", "Our estimate: how much it matters now", true)}{th("relevance", "Fit", "Our estimate: how well Sinced answers this search", true)}{th("competition", "Competition", "Our estimate: how hard it is to be seen. Fewer dots is easier", true)}{live && <th className="s-on">On the live page</th>}{draft && <th className={live ? "" : "s-on"}>{live ? "If the draft ships" : "In our draft"}</th>}{th("rank", "Position", "Where Sinced turns up in Apple’s search results")}<th><span className="vh">Check</span></th></tr></thead>
        <tbody>{shown.map((k) => { const en = k.locale.startsWith("en"), other = <span className="small soft">Needs its own listing</span>; return <tr key={k.id}><td className="s-wide"><Link to={`/store/keywords/${k.id}${query.size ? "?" + query : ""}`}>{k.term}</Link>{k.locale !== "en-US" && <div className="soft small">{lang(k.locale)}</div>}</td>
          <td className="s-est" data-name="Priority"><Pips n={k.priority} what="Priority" /></td><td className="s-est" data-name="Fit"><Pips n={k.relevance} what="Fit" /></td><td className="s-est" data-name="Competition"><Pips n={k.competition} what="Competition" /></td>
          {live && <td className="s-half s-on" data-name="On the live page">{en ? <Said w={says(k.term, live)} /> : other}</td>}{draft && <td className={`s-half ${live ? "" : "s-on"}`} data-name={live ? "If the draft ships" : "In our draft"}>{en ? <Said w={live ? shift(k.term, live, draft) : says(k.term, draft)} /> : live ? <span className="small soft">No change</span> : other}</td>}
          <td data-name="Position"><Rank k={k} /></td><td>{k.tracked ? <Button sm kind="plain" disabled={!!busy} aria-label={`Check position for ${k.term}`} onClick={() => rank(k)}>{busy === k.id ? "Checking" : "Check"}</Button> : <span className="soft small">Not tracked</span>}</td></tr>; })}</tbody></table>
        : <Empty title="No searches yet">Add what someone would type if they wanted Sinced and didn’t know its name.</Empty>}
    </section>
    {id && (open ? <KeywordSheet k={open} live={live} draft={draft} close={close} rank={rank} busy={busy === open.id} bad={bad} clear={() => setBad(null)} /> : <Gone close={close} />)}
  </div>;
}
const RankProblem = ({ text, clear }: { text: string; clear: () => void }) => <div className="notice warn" role="alert"><div className="grow"><b>{text}</b><p>Positions come from Apple’s public search at itunes.apple.com. Apple turns checks away when there are many in a row, so wait a few minutes and try again. If it never works, this network may be blocking it: search the App Store on your phone and count down to Sinced: you can type the position in by opening a keyword.</p></div><Button sm onClick={clear}>Dismiss</Button></div>;
const Rank = ({ k }: { k: Key }) => !k.rank_checked ? <span className="soft small" style={{ whiteSpace: "nowrap" }}>Not checked</span> : <span className="num" title={`Checked ${full(k.rank_checked.slice(0, 10))}`}>{k.rank === null ? <span className="small">Not in the top 200</span> : <b>{number(k.rank)}</b>}{move(k)}</span>;
function move(k: Key) { const h = k.rank_history, a = h.at(-2)?.rank, b = h.at(-1)?.rank; return a && b && a !== b ? <span className="soft small"> {b < a ? "up" : "down"} {Math.abs(a - b)}</span> : null; }
const Gone = ({ close }: { close: () => void }) => <Sheet title="Not here" onClose={close}><Empty title="This was deleted" action={<Button onClick={close}>Back to the list</Button>} /></Sheet>;
const Score = ({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (n: number) => void }) => <div className="field" role="group" aria-label={label}><span>{label}</span><div className="s-score">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onChange(n)}>{n}</button>)}</div><em>{hint}</em></div>;
function KeywordSheet({ k, live, draft, close, rank, busy, bad, clear }: { k: Key; live?: Lst; draft?: Lst; close: () => void; rank: (k: Key) => Promise<boolean>; busy: boolean; bad: string | null; clear: () => void }) {
  const up = (d: Partial<Key>) => void edit("keyword", k.id, d).catch(say), hist = k.rank_history.filter((h): h is { on: string; rank: number } => h.rank !== null), [mine, setMine] = useState("");
  const byHand = () => { const n = Number(mine); if (!Number.isInteger(n) || n < 1) return; up({ rank: n, rank_checked: new Date().toISOString(), rank_history: [...k.rank_history.filter((h) => h.on !== today()), { on: today(), rank: n }].slice(-120) }); setMine(""); };
  return <Sheet title={k.term} onClose={close} foot={<Button kind="danger" onClick={() => { close(); void drop("keyword", k.id, `Deleted “${k.term}”`); }}><Trash2 aria-hidden />Delete</Button>}><div className="stack loose s-page-wrap">
    <section className="stack"><div className="row between wrap"><h3>Position in search</h3><Button sm disabled={busy} onClick={() => rank(k)}><RefreshCw aria-hidden />{busy ? "Checking" : "Check now"}</Button></div>
      {bad && <RankProblem text={bad} clear={clear} />}
      <div className="row wrap"><span className="big">{!k.rank_checked ? "Not checked" : k.rank === null ? "Not in the top 200" : `Number ${number(k.rank)}`}</span>{k.rank_checked && <span className="soft">{short(k.rank_checked.slice(0, 10))}, {lang(k.locale)}</span>}</div>
      {hist.length > 1 ? <div style={{ paddingTop: 30 }}><Series rank points={hist.map((h) => ({ on: h.on, value: h.rank }))} from={hist[0]!.on} to={hist.at(-1)!.on} label={`Position for ${k.term}`} kind="line" h={170} /></div> : <p className="soft small">{hist.length ? "Check again another day and the change is drawn here." : "Each check is kept, so you can see it move."} One check is rough: Apple’s answer can jump by dozens of places within minutes. Trust the direction over several weeks.</p>}
      {k.rank_history.length > 0 && <details><summary>Every check</summary><table className="table"><tbody>{[...k.rank_history].reverse().map((h) => <tr key={h.on}><td>{short(h.on)}</td><td className="num">{h.rank === null ? "Not in the top 200" : `Number ${h.rank}`}</td></tr>)}</tbody></table></details>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); byHand(); }}><input className="input num" style={{ width: 200 }} inputMode="numeric" aria-label="Position you counted on your phone" placeholder="Counted it yourself?" value={mine} onChange={(e) => setMine(e.target.value.replace(/\D/g, ""))} /><Button type="submit" disabled={!mine}>Save position</Button></form>
      <Check checked={k.tracked} onChange={(tracked) => up({ tracked })}>Include it in “Check every position”</Check></section>
    {k.locale.startsWith("en") && (live || draft) && <section className="stack"><h3>Is it on the page?</h3><div className="s-where">{live && <p><b>Live now</b><Said w={says(k.term, live)} /></p>}{draft && <p><b>{live ? "If the draft ships" : "In our draft"}</b><Said w={live ? shift(k.term, live, draft) : says(k.term, draft)} /></p>}</div><p className="soft small">Apple matches words in the title, subtitle and keywords.{live && hidden(live) && " The live keyword field isn’t public, so a word missing here could still be in it."} <Link to="/store/listings">See the listings</Link></p></section>}
    <section className="stack"><h3>Our estimates</h3><div className="s-three"><Score label="Priority" hint="5 is most worth chasing" value={k.priority} onChange={(priority) => up({ priority })} /><Score label="Fit" hint="5 is exactly what Sinced does" value={k.relevance} onChange={(relevance) => up({ relevance })} /><Score label="Competition" hint="5 is owned by giants" value={k.competition} onChange={(competition) => up({ competition })} /></div></section>
    <section className="stack"><TextField label="Search" value={k.term} keep={`keyword/${k.id}/term`} onSave={(term) => term.trim() && up({ term: term.trim() })} /><TextField label="What they’re after" value={k.intent} keep={`keyword/${k.id}/intent`} onSave={(intent) => up({ intent })} /><TextField label="Notes" multiline value={k.notes} keep={`keyword/${k.id}/notes`} onSave={(notes) => up({ notes })} />
      <Select label="Language and store" value={k.locale} options={[...new Set([...Object.keys(LANG), k.locale])].map((l) => [l, lang(l)] as const)} onChange={(locale) => up({ locale, rank: null, rank_checked: null, rank_history: [] })} /></section>
  </div></Sheet>;
}

// ── Listings ──
type FieldName = "title" | "subtitle" | "keywords" | "promo" | "description";
const FIELDS: [FieldName, string, string][] = [["title", "Title", "The strongest place for search words"], ["subtitle", "Subtitle", "Also searched. Shown under the title"], ["keywords", "Keywords", "Never shown to people. Commas, no spaces"], ["promo", "Promotional text", "Not searched. Can change without a new version"], ["description", "Description", "Not searched on the App Store. The first three lines are all most people see"]];
const len = (s: string) => [...s].length;
function flagsFor(l: Lst): Record<FieldName, Flag[]> {
  const out = Object.fromEntries(FIELDS.map(([f]) => [f, f === "keywords" ? lint(l.keywords).filter((x) => x.level === "stop") : lint(l[f])])) as Record<FieldName, Flag[]>;
  for (const [f] of FIELDS) if (len(l[f]) > LIMITS[f]) out[f].unshift({ level: "stop", text: `${len(l[f]) - LIMITS[f]} over the limit. Apple won’t accept it` });
  const t = new Set(words(l.title)), s = new Set(words(l.subtitle));
  if (l.title && !t.has("sinced")) out.title.push({ level: "check", text: "Doesn’t say Sinced" });
  const both = [...s].filter((w) => t.has(w) && !FILLER.has(w)); if (both.length) out.subtitle.push({ level: "check", text: `Already in the title: ${both.join(", ")}. Repeats earn nothing` });
  const ks = words(l.keywords), again = [...new Set(ks.filter((w) => t.has(w) || s.has(w)))], twice = [...new Set(ks.filter((w, i) => ks.indexOf(w) !== i))], shown = new Set([...t, ...s]), near = [...new Set(ks.filter((w) => !shown.has(w) && w.length > 3 && [...shown].some((x) => one(x) === one(w))))];
  if (again.length) out.keywords.push({ level: "check", text: `Already in the title or subtitle: ${again.join(", ")}` });
  if (twice.length) out.keywords.push({ level: "check", text: `Listed twice: ${twice.join(", ")}` });
  if (near.length) out.keywords.push({ level: "check", text: `Same word, one letter apart: ${near.join(", ")}` });
  if (/,\s|\s,/.test(l.keywords)) out.keywords.push({ level: "check", text: "Spaces after commas use up characters" });
  for (const f of ["title", "subtitle"] as const) if (/\bfree\b|[$€£]/i.test(l[f])) out[f].push({ level: "stop", text: "Apple rejects prices and “free” here" });
  return out;
}
const Flags = ({ flags }: { flags: Flag[] }) => (flags.length ? <ul className="s-flags">{flags.map((f, i) => <li key={i} data-level={f.level}>{f.text}</li>)}</ul> : null);
const shotFlags = (l: Lst) => l.screenshots.flatMap((s, i) => lint(s.caption).map((f) => ({ ...f, text: `Screenshot ${i + 1}: ${f.text}` })));
async function mark(l: Lst, to: "chosen" | "live", all: Lst[]) {
  const others = all.filter((x) => x.status === to && x.id !== l.id), was = [l, ...others].map((x) => [x.id, x.status] as const);
  try {
    await edit("listing", l.id, { status: to }); for (const x of others) await edit("listing", x.id, { status: to === "live" ? "retired" : "option" });
    toast(to === "live" ? `“${l.name}” is marked as live` : `“${l.name}” is the one`, { label: "Undo", do: () => void (async () => { for (const [i, status] of was) await edit("listing", i, { status }); })().catch(say) });
  } catch (e) { say(e); }
}
const SHOTS: [string, string][] = [["#0e7c7b", "#fff"], ["#c09cf9", "#2a1c57"], ["#4b800e", "#fff"], ["#fa96a1", "#4a0f1f"], ["#4d4afd", "#fff"], ["#d23c77", "#fff"]];
const Shots = ({ l, n }: { l: Lst; n: number }) => !l.screenshots.length ? <p className="s-noshots">No screenshots written down</p> : <div className="s-shots">{l.screenshots.slice(0, n).map((s, i) => <div key={i} className="s-shot" style={{ background: SHOTS[i % 6]![0], color: SHOTS[i % 6]![1] }}><b>{s.caption}</b><span>{s.concept}</span></div>)}</div>;
const SearchLook = ({ l }: { l: Lst }) => <div className="s-phone s-search"><div className="s-app"><img src="/icon.jpg" alt="" /><div style={{ minWidth: 0 }}><b>{l.title || "No title"}</b><small>{l.subtitle}</small></div><i>Get</i></div><Shots l={l} n={3} /></div>;
const PageLook = ({ l }: { l: Lst }) => <div className="s-phone s-page"><div className="s-app"><img src="/icon.jpg" alt="" /><div><b>{l.title || "No title"}</b><small>{l.subtitle}</small><i>Get</i></div></div><Shots l={l} n={10} />{l.promo && <p>{l.promo}</p>}<p className="s-more">{l.description}</p></div>;

/** Every word on the live page and in the draft, and what happens to it */
function Changes({ live, draft }: { live: Lst; draft: Lst }) {
  const at = (l: Lst) => { const m = new Map<string, [word: string, place: string]>(); for (const k of PLACES) for (const w of words(l[k])) if (!FILLER.has(w) && !m.has(one(w))) m.set(one(w), [w, k]); return m; };
  const a = at(live), b = at(draft), fresh = [...b].filter(([k]) => !a.has(k)), gone = [...a].filter(([k]) => !b.has(k)), kept = [...b].filter(([k]) => a.has(k)).map(([k, [w, place]]) => { const [was, from] = a.get(k)!; return [w, [was !== w && `now “${was}”`, from !== place ? `${from} to ${place}` : place].filter(Boolean).join(", "), from !== place || was !== w] as const; });
  const marks = (text: string, set: [string, unknown][], Tag: "ins" | "del") => { const hit = new Set(set.map(([k]) => k)); return text.split(/([\p{L}\p{N}]+)/u).map((w, i) => (i % 2 && hit.has(one(w.toLowerCase())) ? <Tag key={i}>{w}</Tag> : <Fragment key={i}>{w}{w.includes(",") && <wbr />}</Fragment>)); };
  const group = (name: string, note: string, ws: (readonly [string, string])[]) => <section><h3>{name} <span className="num soft">{ws.length}</span></h3><p className="soft small">{note}</p><ul>{ws.map(([w, place]) => <li key={w}><b>{w}</b> <span className="soft small">{place}</span></li>)}</ul></section>;
  return <section className="card stack loose"><div><h2>What changes if the draft ships</h2><p className="soft" style={{ marginTop: 4 }}>“{draft.name}” against the page people see today. Apple can only match a search to words in these three fields.</p></div>
    <div className="s-diff"><span /><b className="s-dh">Live now</b><b className="s-dh">In the draft</b>{PLACES.map((k) => <Fragment key={k}><b className="s-dk">{FIELDS.find(([f]) => f === k)![1]}</b><p data-name="Live now">{live[k] ? marks(live[k], gone, "del") : <span className="soft">{k === "keywords" ? "Not known. Apple doesn’t show it" : "Empty"}</span>}</p><p data-name="In the draft">{draft[k] ? marks(draft[k], fresh, "ins") : <span className="soft">Empty</span>}</p></Fragment>)}</div>
    <div className="s-words">{group("New words", hidden(live) ? "Some could already be in the live keyword field" : "The page can start to turn up for these", fresh.map(([, x]) => x))}{group("Dropped", gone.length ? "The page stops turning up for these" : "Nothing we know of is lost", gone.map(([, x]) => x))}{group("Kept", "The title counts most, then the subtitle", kept.sort((x, y) => Number(y[2]) - Number(x[2])).map(([w, p]) => [w, p] as const))}</div></section>;
}
function Listings({ id, close }: { id?: string; close: () => void }) {
  const { data: all, error, reload } = useList("listing"), few = useGet<{ numbers: { installs: { now: { value: number; source: Source } | null } } }>("/summary").data?.numbers.installs.now, [brief, setBrief] = useDraft("listing"), [sent, setSent] = useDraft("listing.sent");
  const job = useJob("store-listing", (o) => { if (brief === sent) setBrief(""); toast("A new listing is ready", { label: "Open", do: () => go(`/store/listings/${o.ids[0]}`) }); });
  if (error && !all) return <Problem retry={reload}>{error}</Problem>;
  if (!all) return <Bones n={2} h={320} />;
  const rank = { live: 0, chosen: 1, option: 2, retired: 3 }, shown = [...all].sort((a, b) => rank[a.status] - rank[b.status]), open = all.find((l) => l.id === id), live = all.find((l) => l.status === "live"), draft = all.find((l) => l.status === "chosen");
  const make = async () => { try { const l = await add("listing", { name: "New direction", title: APP.name }); go(`/store/listings/${l.id}`); } catch (e) { say(e); } };
  const line = (l: Lst, f: FieldName, name: string, flags: Flag[]) => <div className="s-line"><span>{name}{!(f === "keywords" && hidden(l)) && <i style={{ fontStyle: "normal" }} className={`num ${len(l[f]) > LIMITS[f] ? "over" : ""}`}>{len(l[f])} of {LIMITS[f]}</i>}</span><p>{l[f] ? l[f].split(/(?<=,)/).map((w, i) => <Fragment key={i}>{w}<wbr /></Fragment>) : <span className="soft">{f === "keywords" && hidden(l) ? "Not known. Apple doesn’t show this field to anyone else" : "Empty"}</span>}</p><Flags flags={flags} /></div>;
  return <div className="stack" style={{ gap: 20 }}>
    {live && draft && <Changes live={live} draft={draft} />}
    {shown.length ? <div className="s-opts" tabIndex={0} role="group" aria-label="Listing directions, side by side">{shown.map((l) => { const fl = flagsFor(l), more = [...fl.promo, ...fl.description, ...shotFlags(l)]; return <article className="card s-opt" key={l.id}>
      <div className="row between top"><h2><Link to={`/store/listings/${l.id}`}>{l.name}</Link></h2><StatusTag status={l.status} /></div>
      <SearchLook l={l} />{line(l, "title", "Title", fl.title)}{line(l, "subtitle", "Subtitle", fl.subtitle)}{line(l, "keywords", "Keywords", fl.keywords)}
      <div className="stack"><div className="s-line"><span>Why</span><p className="soft">{l.reasoning || "Nobody has said yet."}</p></div><div className="s-line"><span>What could go wrong</span><p className="soft">{l.risk || "Nobody has said yet."}</p></div><Flags flags={more} /></div>
      <div className="row wrap" style={{ alignSelf: "end" }}><Link className="btn" to={`/store/listings/${l.id}`}>Open and edit</Link>{["option", "retired"].includes(l.status) && <Button kind="plain" onClick={() => mark(l, "chosen", all)}>Choose this one</Button>}{l.status === "chosen" && <Button kind="plain" onClick={() => mark(l, "live", all)}>It’s live now</Button>}</div></article>; })}</div>
      : <div className="card"><Empty title="No listings yet" action={<Button onClick={make}>Start one</Button>} /></div>}
    <div className="n-two">
      <section className="card stack"><h2>Write another direction</h2><p className="soft">It gets the keywords, the strategy and the limits, and tries something different from the ones above. Saved as an option you can edit.</p>
        <Field label="Anything it should aim for" hint="Leave it empty and it picks"><textarea className="input" rows={2} value={brief} placeholder="Lead with couples counting time together" onChange={(e) => setBrief(e.target.value)} /></Field>
        <div className="row wrap"><AIButton kind="main" disabled={job.running} onClick={() => { setSent(brief); return job.start("listing", { brief }); }}>Write a listing</AIButton><Button kind="plain" onClick={make}>Start from blank</Button></div><Working job={job} label="Writing a listing" /></section>
      <section className="card stack"><h2>Testing which page works better</h2><p className="soft">Apple can show visitors up to three versions of a page and count downloads. {few ? <>With about {number(few.value)} new installs a month <SourceTag source={few.source} />, no test would reach an answer. So change one thing at a time and compare four weeks before with four weeks after.</> : "Until downloads run into the hundreds a week, no test would reach an answer. So change one thing at a time and compare four weeks before with four weeks after."}</p><div><Link className="btn" to="/experiments">Go to experiments</Link></div></section>
    </div>
    {id && (open ? <ListingSheet key={id} l={open} all={all} close={close} /> : <Gone close={close} />)}
  </div>;
}
function ListingSheet({ l, all, close }: { l: Lst; all: Lst[]; close: () => void }) {
  const up = (d: Partial<Lst>) => void edit("listing", l.id, d).catch(say), fl = flagsFor(l), [ask, setAsk] = useDraft(`refine.${l.id}`), [sent, setSent] = useDraft(`refine.sent.${l.id}`), [look, setLook] = useState<"page" | "search">("page"), [done, setDone] = useState<Rewrite | null>(null), live = l.status === "live";
  const job = useJob(`listing-refine-${l.id}`, (o) => { if (ask === sent) setAsk(""); setDone(o); });
  const shots = l.screenshots, putShot = (i: number, d: Partial<(typeof shots)[number]>) => up({ screenshots: shots.map((s, j) => (j === i ? { ...s, ...d } : s)) }), moveShot = (i: number, by: number) => { const s = [...shots]; [s[i], s[i + by]] = [s[i + by]!, s[i]!]; up({ screenshots: s }); };
  const stops = Object.values(fl).flat().length + shotFlags(l).length;
  const twin = async () => { const { id: _, created_at: _a, updated_at: _b, ...d } = l; try { const c = await add("listing", { ...d, name: `${l.name}, copy`, status: "option", origin: "you" }); go(`/store/listings/${c.id}`); toast("This is the copy"); } catch (e) { say(e); } };
  const everything = [...FIELDS.map(([f, n]) => `${n.toUpperCase()}\n${l[f]}`), `SCREENSHOTS\n${shots.map((s, i) => `${i + 1}. ${s.caption}\n   ${s.concept}`).join("\n")}`].join("\n\n");
  const back = async () => { try { await undoRewrite("listing", l.id, done!); setDone(null); } catch (e) { say(e); } };
  return <Sheet wide title={l.name} onClose={close} actions={<StatusTag status={l.status} />} foot={<>
    {l.status !== "chosen" && l.status !== "live" && <Button kind="main" onClick={() => { close(); return mark(l, "chosen", all); }}><Tick aria-hidden />Choose this one</Button>}{l.status !== "live" && <Button kind={l.status === "chosen" ? "main" : undefined} onClick={() => { close(); return mark(l, "live", all); }}>It’s live now</Button>}
    <Button onClick={() => copy(everything, "Copied the whole listing")}><Copy aria-hidden />Copy all</Button><Button onClick={twin}>Duplicate</Button><Button kind="danger" style={{ marginLeft: "auto" }} onClick={() => { close(); void drop("listing", l.id, `Deleted “${l.name}”`); }}><Trash2 aria-hidden />Delete</Button></>}>
    <div className="s-edit s-page-wrap"><div className="stack loose">
      {live ? <div className="notice"><div className="stack tight"><p><b>This is a record of the page people see today.</b> Changing it here changes nothing on the App Store, so only correct it. To try new words, make a copy.</p><div><Button sm onClick={twin}><Copy aria-hidden />Start a draft from this</Button></div></div></div> : <section className="card stack" style={{ background: "var(--field)", boxShadow: "none" }}><h3>Ask for a rewrite</h3><div className="row wrap s-asks">{[...(stops ? ["Fix everything that’s flagged and change nothing else"] : []), "Make the first three lines of the description pull harder", "Make the captions shorter"].map((x) => <Button key={x} sm onClick={() => setAsk(x)}>{x}</Button>)}</div>
        <textarea className="input" style={{ background: "var(--card)" }} rows={2} aria-label="What to change" placeholder="Say what to change" value={ask} onChange={(e) => setAsk(e.target.value)} /><div><AIButton disabled={!ask.trim() || job.running} onClick={() => { setDone(null); setSent(ask); return job.start("refine", { type: "listing", id: l.id, instruction: ask.trim() + (/flagged/.test(ask) ? `\nFlags: ${[...FIELDS.flatMap(([f, n]) => fl[f].map((x) => `${n}: ${x.text}`)), ...shotFlags(l).map((x) => x.text)].join("; ")}` : "") }); }}>Rewrite it</AIButton></div>
        <Working job={job} label="Rewriting" />{done && <div className="notice" role="status" style={{ background: "var(--card)", alignItems: "center" }}><span className="grow">{done.rev == null ? "Nothing changed. Try asking another way." : done.changed || "Rewritten."}</span>{done.rev != null && <Button sm onClick={back}>Undo</Button>}</div>}</section>}
      <TextField label="Name for this direction, only you see it" value={l.name} keep={`listing/${l.id}/name`} onSave={(name) => name.trim() && up({ name })} />
      {FIELDS.map(([f, name, hint]) => <div className="stack tight" key={f}><TextField label={`${name}. ${hint}`} value={l[f]} keep={`listing/${l.id}/${f}`} limit={LIMITS[f]} multiline={f !== "title" && f !== "subtitle"} onSave={(v) => up({ [f]: v })} />{f === "keywords" && hidden(l) && <p className="soft small">Not known: Apple doesn’t show this field to anyone else. Copy it from App Store Connect, under the version that’s live.</p>}<div className="row between top"><Flags flags={fl[f]} /><span className="grow" /><CopyButton text={l[f]} label={`Copy ${name.toLowerCase()}`} /></div></div>)}
      <section><h3>Screenshots</h3><p className="soft" style={{ margin: "4px 0 10px" }}>The first three show up in search and do most of the persuading. Whether Apple reads captions for search is disputed, so write them for people.</p>
        {shots.map((s, i) => <div className="s-shotrow" key={i}><b className="num">{i + 1}</b><div className="stack tight"><TextField label="Caption" value={s.caption} keep={`listing/${l.id}/screenshots/${i}/caption`} onSave={(caption) => putShot(i, { caption })} hint={words(s.caption).length > 6 ? "Long for a phone. Six words or fewer reads best" : undefined} /><TextField label="What it shows" multiline value={s.concept} keep={`listing/${l.id}/screenshots/${i}/concept`} onSave={(concept) => putShot(i, { concept })} /><Flags flags={lint(s.caption)} /></div>
          <div className="row"><Button icon sm kind="plain" aria-label={`Move screenshot ${i + 1} up`} disabled={!i} onClick={() => moveShot(i, -1)}><ArrowUp aria-hidden /></Button><Button icon sm kind="plain" aria-label={`Move screenshot ${i + 1} down`} disabled={i === shots.length - 1} onClick={() => moveShot(i, 1)}><ArrowDown aria-hidden /></Button><Button icon sm kind="plain" aria-label={`Remove screenshot ${i + 1}`} onClick={() => up({ screenshots: shots.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Button></div></div>)}
        {shots.length < 10 && <Button sm onClick={() => up({ screenshots: [...shots, { caption: "", concept: "" }] })}><Plus aria-hidden />Add a screenshot</Button>}</section>
      <TextField label="Why this could work" multiline value={l.reasoning} keep={`listing/${l.id}/reasoning`} onSave={(reasoning) => up({ reasoning })} /><TextField label="What could go wrong" multiline value={l.risk} keep={`listing/${l.id}/risk`} onSave={(risk) => up({ risk })} />
      <Versions l={l} />
    </div>
    <aside className="s-look"><div className="seg" role="group" aria-label="Preview">{([["page", "On its page"], ["search", "In search"]] as const).map(([v, n]) => <button key={v} aria-pressed={look === v} onClick={() => setLook(v)}>{n}</button>)}</div>{look === "page" ? <PageLook l={l} /> : <SearchLook l={l} />}<p className="soft small">A sketch of Apple’s layout. The pictures show each caption and what the screenshot should contain, not the finished art. It updates a second after you stop typing.</p></aside></div>
  </Sheet>;
}
type Old = { n: number; at: string; why: string; data: Lst };
function Versions({ l }: { l: Lst }) {
  const path = `/r/listing/${l.id}/revisions`, { data, error } = useGet<Old[]>(path);
  useEffect(() => void refresh(path), [l.updated_at, path]);
  const revert = async (n: number) => { try { await api(`/r/listing/${l.id}/revert/${n}`, "POST"); await refresh("/r/listing"); toast("Went back. The version you left is in the list too"); } catch (e) { say(e); } };
  if (error) return null;
  // Each entry is how the listing was before a change, so compare it with what came after
  return <section><h3>Earlier versions</h3>{!data?.length ? <p className="soft" style={{ marginTop: 4 }}>None yet. Every change you make is kept here.</p> : data.slice(0, 20).map((r, i) => { const next = data[i - 1]?.data ?? l, diff = [...FIELDS.map(([f, n]) => [f, n] as const), ["name", "Name"] as const, ["reasoning", "Why"] as const, ["risk", "Risk"] as const].filter(([f]) => r.data[f] !== next[f]), pics = JSON.stringify(r.data.screenshots) !== JSON.stringify(next.screenshots), what = [...diff.map(([, n]) => n), ...(pics ? ["Screenshots"] : []), ...(r.data.status !== next.status ? ["Status"] : [])];
    return <details className="s-old" key={r.n}><summary><span className="grow"><b>{what.join(", ") || "Small change"}</b> <span className="soft small">changed {new Date(data[i - 1]?.at ?? l.updated_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{r.why && `. ${r.why}`}</span></span></summary>
      <div className="stack" style={{ padding: "10px 0" }}>{diff.map(([f, n]) => <div className="s-line" key={f}><span>{n}</span><p className="pre"><del>{cut(r.data[f], next[f])}</del></p><p className="pre"><ins>{cut(next[f], r.data[f])}</ins></p></div>)}{pics && <ol>{r.data.screenshots.map((s, j) => <li key={j}>{s.caption}</li>)}</ol>}<div><Button sm onClick={() => revert(r.n)}>Go back to the older one</Button></div></div></details>; })}</section>;
}
/** Only the part of a long text that differs, with a little around it */
function cut(a: string, b: string) { if (a.length < 160) return a || "(empty)"; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && a.at(-1 - j) === b.at(-1 - j)) j++; const from = Math.max(0, i - 40), to = Math.min(a.length, a.length - j + 40); return `${from ? "…" : ""}${a.slice(from, to)}${to < a.length ? "…" : ""}`; }

// ── Competitors ──
type Live = { id: string; name: string; seller: string; price: string | null; rating: number | null; ratings: number; version: string; updated: string; description: string; icon: string; screenshots: string[]; url: string };
const appId = (c: Comp) => /(?:\/id|apps\/|ios-|apple\/)(\d{8,11})/.exec([c.source_url, ...c.facts.map((f) => f.value), c.body].join(" "))?.[1];
function useLive() {
  const [live, set] = useState<Record<string, Live>>({}), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const look = async (ids: string[]) => { setBusy(true); setError(null); try { const r = await api<Live[]>(`/lookup?ids=${ids.join(",")}`); set((x) => ({ ...x, ...Object.fromEntries(r.map((a) => [a.id, a])) })); if (!r.length) setError("The US App Store has no app with that number."); return r; } catch (e) { setError((e as Error).message); return []; } finally { setBusy(false); } };
  return { live, error, busy, look, clear: () => setError(null) };
}
const LiveFacts = ({ a }: { a: Live }) => <p className="small"><b className="num">{a.rating ? a.rating.toFixed(1) : "No rating"}</b>{a.ratings > 0 && ` from ${number(a.ratings)} ratings`}, {a.price ?? "price unknown"}, updated {short(a.updated.slice(0, 10))} {a.updated.slice(0, 4)} <span className="soft">(US store, just now)</span></p>;
function Competitors({ id, close }: { id?: string; close: () => void }) {
  const once = useOnce();
  const { data, error, reload } = useList("strategy"), l = useLive(), [link, setLink] = useState("");
  if (error && !data) return <Problem retry={reload}>{error}</Problem>;
  if (!data) return <Bones n={3} h={160} />;
  const rank = { first: 0, next: 1, later: 2, avoid: 3 }, all = data.filter((c) => c.kind === "competitor").sort((a, b) => rank[a.priority] - rank[b.priority] || a.order - b.order), open = all.find((c) => c.id === id), ids = all.map(appId).filter((x): x is string => !!x), us = l.live[APP.id];
  const make = async () => {
    const v = link.trim(); if (!v) return; const num = /(?:id)?(\d{8,11})\b/.exec(v)?.[1], dup = num && all.find((c) => appId(c) === num); if (dup) { setLink(""); return go(`/store/competitors/${dup.id}`); }
    let title = v, url = ""; if (num) { url = `https://apps.apple.com/app/id${num}`; const [a] = await l.look([num]); title = a?.name ?? `App ${num}`; } else if (/^https?:/.test(v)) { url = v; title = new URL(v).hostname; }
    try { const c = await add("strategy", { kind: "competitor", title, source_url: url, evidence: "hypothesis", priority: "next", facts: ["Audience", "Price", "How it spreads"].map((label) => ({ label, value: "" })) }); setLink(""); go(`/store/competitors/${c.id}`); } catch (e) { say(e); }
  };
  return <div className="stack" style={{ gap: 16 }}>
    <div className="s-tools"><form onSubmit={(e) => { e.preventDefault(); once(make); }}><input className="input" aria-label="Add an app" placeholder="Add an app: its name, or its App Store link" value={link} onChange={(e) => setLink(e.target.value)} /><Button type="submit" disabled={!link.trim() || l.busy}><Plus aria-hidden />Add</Button></form><Button disabled={l.busy} onClick={() => l.look([APP.id, ...ids])}><RefreshCw aria-hidden />{l.busy ? "Looking" : "Look up ratings and prices"}</Button></div>
    {l.error && <LookProblem text={l.error} retry={() => l.look([APP.id, ...ids])} />}
    {us && <section className="card row"><img src="/icon.jpg" alt="" width={44} height={44} style={{ borderRadius: 10 }} /><div className="grow"><h3>{us.name}</h3><LiveFacts a={us} /></div><span className="chip">Version {us.version}</span></section>}
    <div className="s-comps">{all.map((c) => { const a = l.live[appId(c) ?? ""], price = c.facts.find((f) => f.label === "Price")?.value; return <article className="card s-comp" key={c.id}><div className="row between top"><h3><Link to={`/store/competitors/${c.id}`}>{c.title}</Link></h3>{c.priority === "first" && <span className="chip">Closest</span>}</div><p className="soft">{c.summary}</p>{a ? <LiveFacts a={a} /> : price && <p className="small">{price}</p>}<div style={{ alignSelf: "end" }}><EvidenceTag level={c.evidence} /></div></article>; })}</div>
    {id && (open ? <CompSheet c={open} l={l} close={close} /> : <Gone close={close} />)}
  </div>;
}
const LookProblem = ({ text, retry }: { text: string; retry: () => void }) => <Problem retry={retry}><b>{text}</b> The notes saved here still stand. Live ratings and prices come from itunes.apple.com, so check that this network allows it.</Problem>;
/** Apple’s picture host may be blocked where its lookup isn’t */
const hide = (e: { currentTarget: HTMLImageElement }) => { e.currentTarget.style.display = "none"; };
function CompSheet({ c, l, close }: { c: Comp; l: ReturnType<typeof useLive>; close: () => void }) {
  const up = (d: Partial<Comp>) => void edit("strategy", c.id, d).catch(say), num = appId(c), a = num ? l.live[num] : undefined, putFact = (i: number, d: object) => up({ facts: c.facts.map((f, j) => (j === i ? { ...f, ...d } : f)) }), [kept, setKept] = useState(false);
  const keep = () => { if (!a) return; const now = `${a.rating ? `${a.rating.toFixed(1)} from ${number(a.ratings)} ratings` : "No ratings yet"}, ${a.price ?? "price unknown"} (US store, ${short(today())} ${today().slice(0, 4)})`; up({ facts: [...c.facts.filter((f) => f.label !== "App Store"), { label: "App Store", value: now }] }); setKept(true); };
  return <Sheet title={c.title} onClose={close} actions={c.source_url && <a className="btn sm" href={c.source_url} target="_blank" rel="noreferrer">Source<ArrowUpRight aria-hidden /></a>} foot={<><Link className="btn" to={`/strategy/${c.id}`}>Open in strategy</Link><Button kind="danger" style={{ marginLeft: "auto" }} onClick={() => { close(); void drop("strategy", c.id, `Deleted “${c.title}”`); }}><Trash2 aria-hidden />Delete</Button></>}><div className="stack loose s-page-wrap">
    <div className="row wrap"><EvidenceTag level={c.evidence} />{num && !a && <Button sm disabled={l.busy} onClick={() => l.look([num])}><RefreshCw aria-hidden />{l.busy ? "Looking" : "Look it up live"}</Button>}</div>
    {l.error && <LookProblem text={l.error} retry={() => num && l.look([num])} />}
    {a && <section className="stack"><div className="row"><img src={a.icon} onError={hide} alt="" width={56} height={56} style={{ borderRadius: 13 }} /><div className="grow"><h3>{a.name}</h3><LiveFacts a={a} /></div><Button sm disabled={kept} onClick={keep}>{kept ? "Kept" : "Keep these facts"}</Button></div>{a.screenshots?.length > 0 && <div className="row scroll-x" style={{ paddingBottom: 6 }}>{a.screenshots.slice(0, 6).map((s) => <img key={s} src={s} onError={hide} alt="" loading="lazy" style={{ height: 260, borderRadius: 14 }} />)}</div>}<details><summary>Their description</summary><p className="pre soft">{a.description}</p></details></section>}
    {c.body && <Md>{c.body}</Md>}
    <section className="stack"><h3>Facts</h3>{c.facts.map((f, i) => <div className="s-fact" key={i}><TextField label="What" value={f.label} keep={`strategy/${c.id}/facts/${i}/label`} onSave={(label) => putFact(i, { label })} /><TextField label="Answer" multiline value={f.value} keep={`strategy/${c.id}/facts/${i}/value`} onSave={(value) => putFact(i, { value })} /><Button icon kind="plain" aria-label={`Remove ${f.label || "fact"}`} onClick={() => up({ facts: c.facts.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Button></div>)}<div><Button sm onClick={() => up({ facts: [...c.facts, { label: "", value: "" }] })}><Plus aria-hidden />Add a fact</Button></div></section>
    <section className="stack"><TextField label="Name" value={c.title} keep={`strategy/${c.id}/title`} onSave={(title) => title.trim() && up({ title })} /><TextField label="In a line" multiline value={c.summary} keep={`strategy/${c.id}/summary`} onSave={(summary) => up({ summary })} /><TextField label="Notes" multiline value={c.body} keep={`strategy/${c.id}/body`} onSave={(body) => up({ body })} /><TextField label="Link" type="url" value={c.source_url} keep={`strategy/${c.id}/source_url`} onSave={(source_url) => up({ source_url })} />
      <Select label="How sure are we" value={c.evidence} options={[["verified", "Verified, seen in the original source"], ["reported", "Reported by someone else"], ["hypothesis", "Our own guess"]]} onChange={(evidence) => up({ evidence })} /></section>
  </div></Sheet>;
}

// ── Reviews ──
const Stars = ({ n }: { n: number }) => <span className="s-stars" role="img" aria-label={`${n} of 5 stars`}>{"★".repeat(n)}<i>{"★".repeat(5 - n)}</i></span>;
function Reviews({ id, close }: { id?: string; close: () => void }) {
  const { data: all, error, reload } = useList("review"), status = useGet<{ app_store: { key: boolean; last_reviews: string | null } }>("/status").data, { query } = useRoute(), theme = query.get("theme"), [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  const themes = useMemo(() => [...Map.groupBy((all ?? []).filter((r) => r.theme), (r) => r.theme)].sort((a, b) => b[1].length - a[1].length), [all]);
  if (error && !all) return <Problem retry={reload}>{error}</Problem>;
  if (!all) return <Bones n={3} />;
  const shown = all.filter((r) => !theme || r.theme === theme).sort((a, b) => b.on.localeCompare(a.on)), open = all.find((r) => r.id === id), mean = all.reduce((n, r) => n + r.rating, 0) / all.length, ready = status?.app_store.key;
  const sync = async () => { setBusy(true); setBad(null); try { const n = all.length; await api("/sync/reviews", "POST"); await refresh("/r/review"); void refresh("/status"); toast(n ? "Reviews are up to date" : "Reviews brought in"); } catch (e) { setBad((e as Error).message); } finally { setBusy(false); } };
  const byHand = <Link className="btn main-action" to="/store/reviews/new"><Plus aria-hidden />Add a review</Link>, fetchThem = ready ? <Button disabled={busy} onClick={sync}><RefreshCw aria-hidden />{busy ? "Fetching" : "Fetch from Apple"}</Button> : <Link className="btn" to="/settings">Connect App Store Connect</Link>;
  return <div className="stack" style={{ gap: 16 }}>
    {bad && <Problem retry={sync}>{bad}</Problem>}
    {!all.length ? <div className="card"><Empty title="No reviews here yet" action={<div className="row wrap" style={{ justifyContent: "center" }}>{byHand}{fetchThem}</div>}>{ready ? "Fetch them from Apple, or copy one in." : "With an App Store Connect key they arrive by themselves. Until then, copy any you find on the App Store page. People’s own words are the best captions you’ll get."}</Empty></div>
    : <div className="s-revs"><section className="card stack"><div><span className="big">{mean.toFixed(1)}</span> <span className="soft">from {plural(all.length, "written review")}</span></div>
        <div className="s-dist">{[5, 4, 3, 2, 1].map((n) => { const c = all.filter((r) => r.rating === n).length; return <Fragment key={n}><span className="num small">{n}</span><div><i style={{ width: `${(c / Math.max(...[1, 2, 3, 4, 5].map((x) => all.filter((r) => r.rating === x).length))) * 100}%` }} /></div><span className="num small">{c}</span></Fragment>; })}</div>
        <p className="soft small">Only the reviews in this list. Apple’s own average also counts people who tapped stars and wrote nothing.{all.length < 10 && " With this few, one review moves the average a lot."}</p>
        {themes.length > 0 && <><h3>What they’re about</h3><div className="row wrap">{themes.map(([t, rs]) => <button key={t} className="s-theme" aria-pressed={theme === t} onClick={() => go(theme === t ? "/store/reviews" : `/store/reviews?theme=${encodeURIComponent(t)}`, true)}>{t} <span className="num">{rs.length}</span></button>)}</div></>}
        <div className="row wrap">{byHand}{fetchThem}</div></section>
      <section className="card"><div>{shown.map((r) => <article className="s-review" key={r.id}><div className="row between"><Stars n={r.rating} /><span className="soft small">{relative(r.on)}</span></div>{r.title && <h3>{r.title}</h3>}{r.body && <p className="pre">{r.body}</p>}<p className="soft small">{[r.author, r.country, r.source === "manual" ? "Added by hand" : "From App Store Connect"].filter(Boolean).join(", ")}</p><div className="row wrap"><Theme r={r} known={themes.map(([t]) => t)} /><Link className="btn sm plain" to={`/store/reviews/${r.id}${query.size ? "?" + query : ""}`}>{r.source === "manual" ? "Edit" : "Open"}</Link>{(r.body || r.title) && <CopyButton text={r.body || r.title} label="Copy words" />}</div></article>)}{!shown.length && <Empty title="None with this theme" action={<Button onClick={() => go("/store/reviews")}>Show all</Button>} />}</div></section></div>}
    {id === "new" ? <NewReview close={close} /> : id && (open ? <Sheet title={open.title || `${open.rating} star review`} onClose={close} foot={open.source === "manual" && <Button kind="danger" onClick={() => { close(); void drop("review", open.id, "Review deleted"); }}><Trash2 aria-hidden />Delete</Button>}><ReviewForm r={open} /></Sheet> : <Gone close={close} />)}
  </div>;
}
function Theme({ r, known }: { r: Rev; known: string[] }) {
  const [v, set] = useState(r.theme); useEffect(() => set(r.theme), [r.theme]);
  const save = () => v.trim() !== r.theme && void edit("review", r.id, { theme: v.trim() }).catch(say);
  return <><input className="input" style={{ width: 180, minHeight: 40, paddingBlock: 6 }} aria-label="Theme of this review" placeholder="Theme, like widgets" list="s-themes" value={v} onChange={(e) => set(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && save()} /><datalist id="s-themes">{known.map((t) => <option key={t} value={t} />)}</datalist></>;
}
function ReviewForm({ r }: { r: Rev }) {
  const up = (d: Partial<Rev>) => void edit("review", r.id, d).catch(say);
  if (r.source !== "manual") return <div className="stack"><Stars n={r.rating} /><p className="pre">{r.body}</p><p className="soft">{[r.author, r.country, full(r.on)].filter(Boolean).join(", ")}</p><TextField label="Theme" value={r.theme} keep={`review/${r.id}/theme`} onSave={(theme) => up({ theme: theme.trim() })} /></div>;
  return <div className="stack loose"><Score label="Stars" hint="As shown on the App Store" value={r.rating} onChange={(rating) => up({ rating })} /><TextField label="Title" value={r.title} keep={`review/${r.id}/title`} onSave={(title) => up({ title })} /><TextField label="What they wrote" multiline value={r.body} keep={`review/${r.id}/body`} onSave={(body) => up({ body })} /><TextField label="Name shown" value={r.author} keep={`review/${r.id}/author`} onSave={(author) => up({ author })} /><TextField label="Country" value={r.country} keep={`review/${r.id}/country`} onSave={(country) => up({ country })} /><TextField label="Date" type="date" value={r.on} keep={`review/${r.id}/on`} onSave={(on) => on && up({ on })} /><TextField label="Theme" value={r.theme} keep={`review/${r.id}/theme`} onSave={(theme) => up({ theme: theme.trim() })} /></div>;
}
const REVIEW = "growth.review.draft";
function NewReview({ close }: { close: () => void }) {
  const blank = { rating: 0, title: "", body: "", author: "", country: "", theme: "", on: today() }, [d, set] = useState(() => { try { return { ...blank, ...JSON.parse(localStorage.getItem(REVIEW) ?? "{}") } as typeof blank; } catch { return blank; } }), [busy, setBusy] = useState(false);
  const up = (x: Partial<typeof blank>) => { const n = { ...d, ...x }; set(n); try { localStorage.setItem(REVIEW, JSON.stringify(n)); } catch {} };
  const input = (k: "title" | "author" | "country" | "theme", label: string): ReactNode => <Field label={label}><input className="input" value={d[k]} onChange={(e) => up({ [k]: e.target.value })} /></Field>;
  const save = async () => { setBusy(true); try { await add("review", { ...d, source: "manual" }); localStorage.removeItem(REVIEW); close(); toast("Review added"); } catch (e) { say(e); setBusy(false); } };
  return <Sheet title="Add a review" onClose={close} foot={<Button kind="main" disabled={busy || !d.rating || (!d.body.trim() && !d.title.trim())} onClick={save}>Add review</Button>}><div className="stack loose"><p className="notice">Only real ones, copied word for word. The advisor treats these as evidence.</p><Score label="Stars" hint="As shown on the App Store" value={d.rating} onChange={(rating) => up({ rating })} />{input("title", "Title")}<Field label="What they wrote"><textarea className="input" rows={4} value={d.body} onChange={(e) => up({ body: e.target.value })} /></Field>{input("author", "Name shown")}{input("country", "Country")}<Field label="Date"><input className="input" type="date" max={today()} value={d.on} onChange={(e) => e.target.value && up({ on: e.target.value })} /></Field>{input("theme", "What it’s about, in a word or two")}</div></Sheet>;
}
