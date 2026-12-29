// Numbers: what was measured, where it came from, and what's still missing.
// Sums follow the server's rule: only real sources, and the most direct one wins.
import { ArrowUpRight, FileUp, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { campaignStatus, covers, METRICS, PLATFORMS, SOURCES, TERRITORIES, type MetricKey, type MetricRow, type Platform, type Source, type Territory } from "../../../shared/schema.ts";
import { api, refresh, refreshAll, say, useGet, useList } from "../api.ts";
import { Rows, Series, Share, type Point } from "../charts.tsx";
import { addDays, daysBetween, full, number, plural, relative, short, today } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { Bones, Button, Check, CopyButton, Empty, Field, Head, Problem, Segmented, Select, Sheet, SourceTag, StatusTag, TextField, toast } from "../ui.tsx";

const KEYS = Object.keys(METRICS) as MetricKey[];
const REAL: Source[] = ["connected", "import", "manual"];
const GROUPS: [string, string][] = [["store", "App Store"], ["app", "In the app"], ["share", "Sharing"], ["content", "Posts"], ["social", "Followers"], ["money", "Money"]];
const PLAIN: Record<MetricKey, string> = {
  impressions: "Times the icon or listing appeared on someone’s App Store screen. Seen, not opened.",
  page_views: "Times someone opened the full App Store page.",
  downloads: "People who got Sinced for the first time. Updates and re-downloads don’t count.",
  ratings: "How many people have rated Sinced so far, stars alone included.",
  installs: "New copies of the app that opened and reported in. Usually lower than downloads: some people never open it, and some turn off usage data.",
  activated: "New people who made their first counter on the day they installed. Someone who doesn’t has only seen an empty app.",
  active_users: "Different people who opened the app that day.",
  active_users_30d: "Different people who used the app at least once in the 30 days up to the date shown.",
  returned_30d: "Of those active people, the ones who used it on two or more different days. The plainest sign the app is worth keeping.",
  widget_share: "Of active people, how many have a Sinced widget on their phone. A widget is a daily reminder the app exists.",
  counters_created: "Counters people made.",
  milestones: "Times a counter reached a day worth marking, like 7, 30 or 100.",
  shares_opened: "Times someone opened the share sheet from a counter.",
  shares: "Cards that were really sent or saved.",
  referral_visits: "Visits to the website from a link on a shared card.",
  tips: "Tips left in the app. A count, not an amount.",
  followers: "People following Sinced on social accounts, on that day.",
  views: "Times posts were played or seen. One person can be several views.",
  reach: "Different accounts that saw a post.",
  likes: "The cheapest reaction. Nice, and rarely worth much.",
  comments: "Comments on posts.",
  saves: "People who kept a post for later. A strong sign it’s useful.",
  sends: "People who passed a post to someone else. The strongest sign a post can travel.",
  link_taps: "Taps on the link in the bio or the post.",
};

// ── Reading rows honestly ──
type Read = { value: number; source: Source; from: string; to: string; /** One figure covering several days */ total: boolean; perDay: Map<string, number>; points: Point[]; posts: number; note: string };
const LEVEL_DAYS: Partial<Record<MetricKey, number>> = { active_users_30d: 30, returned_30d: 30, widget_share: 30 };
export function best(rows: MetricRow[]): MetricRow[] {
  const m = new Map<string, MetricRow>();
  for (const r of rows) { if (!REAL.includes(r.source)) continue; const k = `${r.on}|${r.key}|${r.content_id ?? ""}|${covers(r)}`, old = m.get(k); if (!old || REAL.indexOf(r.source) < REAL.indexOf(old.source)) m.set(k, r); }
  return [...m.values()].sort((a, b) => a.on.localeCompare(b.on));
}
const weakest = (rows: MetricRow[]) => REAL.filter((s) => rows.some((r) => r.source === s)).at(-1)!;
const point = (r: MetricRow): Point => ({ on: r.on, value: r.value, source: r.source, note: r.note });
function read(all: MetricRow[], key: MetricKey, from: string, to: string): Read | null {
  const rows = all.filter((r) => r.key === key && r.on >= from && r.on <= to), whole = rows.filter((r) => !r.content_id);
  if (!whole.length) {
    if (METRICS[key].group !== "content" || !rows.length) return null;
    // Numbers on a post are running totals, so only its latest reading counts
    const last = [...new Map(rows.map((r) => [r.content_id, r])).values()];
    return { value: last.reduce((n, r) => n + r.value, 0), source: weakest(last), from: rows[0]!.on, to: rows.at(-1)!.on, total: true, perDay: new Map(), points: [], posts: last.length, note: "" };
  }
  const last = whole.at(-1)!, base = { posts: 0, note: last.note, to: last.on };
  if (!METRICS[key].sum) { const n = LEVEL_DAYS[key]; return { ...base, value: last.value, source: last.source, from: n ? addDays(last.on, 1 - n) : last.on, total: !!n, perDay: new Map(), points: whole.map(point) }; }
  const daily = whole.filter((r) => covers(r) === 1);
  if (!daily.length) return { ...base, value: last.value, source: last.source, from: addDays(last.on, 1 - covers(last)), total: true, perDay: new Map(), points: whole.map(point) };
  const perDay = new Map(daily.map((r) => [r.on, r.value])), synced = daily.filter((r) => r.source !== "manual");
  // Exports and syncs leave out days when nothing happened, so inside their stretch a missing day is zero
  if (synced.length > 1) for (let d = synced[0]!.on; d <= synced.at(-1)!.on; d = addDays(d, 1)) if (!perDay.has(d)) perDay.set(d, 0);
  return { ...base, value: daily.reduce((n, r) => n + r.value, 0), source: weakest(daily), from: daily[0]!.on, to: daily.at(-1)!.on, total: false, perDay, points: daily.map(point), note: daily.length === 1 ? last.note : "" };
}
/** Both figures over the same days, or null when no fair comparison exists */
function together(a: Read, b: Read): { a: number; b: number; days: number; to: string } | null {
  if (a.posts || b.posts) return null;
  if (a.total && b.total) {
    const from = a.from > b.from ? a.from : b.from, to = a.to < b.to ? a.to : b.to, shared = daysBetween(from, to) + 1, longest = Math.max(daysBetween(a.from, a.to), daysBetween(b.from, b.to)) + 1;
    return shared / longest >= 0.8 ? { a: a.value, b: b.value, days: longest, to } : null;
  }
  if (a.total || b.total) {
    const t = a.total ? a : b, d = a.total ? b : a, days = daysBetween(t.from, t.to) + 1, inside = [...d.perDay].filter(([on]) => on >= t.from && on <= t.to), sum = inside.reduce((n, [, v]) => n + v, 0);
    return inside.length / days >= 0.8 ? (a.total ? { a: a.value, b: sum, days, to: t.to } : { a: sum, b: b.value, days, to: t.to }) : null;
  }
  const shared = [...a.perDay.keys()].filter((d) => b.perDay.has(d)).sort();
  return shared.length ? { a: shared.reduce((n, d) => n + a.perDay.get(d)!, 0), b: shared.reduce((n, d) => n + b.perDay.get(d)!, 0), days: shared.length, to: shared.at(-1)! } : null;
}
/** Part of a group, so nothing but exactly the same days will do */
function within(whole: Read, part: Read) {
  const same = (t: Read, d: Read) => [...d.perDay.keys()].filter((on) => on >= t.from && on <= t.to).length === daysBetween(t.from, t.to) + 1;
  return whole.total && part.total ? (whole.from === part.from && whole.to === part.to ? together(whole, part) : null) : whole.total ? (same(whole, part) ? together(whole, part) : null) : part.total ? (same(part, whole) ? together(whole, part) : null) : together(whole, part);
}
const when = (r: Read) => (r.posts ? `Latest reading, ${plural(r.posts, "post")}` : r.from === r.to ? short(r.to) : r.total ? `${daysBetween(r.from, r.to) + 1} days to ${short(r.to)}` : `${short(r.from)} to ${short(r.to)}`);
const unit = (k: MetricKey) => (k === "widget_share" ? "%" : "");
const pct = (n: number) => (n > 0 && n < 0.1 ? `${(n * 100).toFixed(1)}%` : `${Math.round(n * 100)}%`);
const reload = () => { refreshAll("/metrics"); refreshAll("/summary"); };

type Status = { posthog: { ready: boolean; last: string | null }; app_store: { key: boolean; vendor: boolean; last_sales: string | null } };
type Perf = { id: string; title: string; platform: Platform; territory: Territory; campaign_id: string | null; published_on: string | null; numbers: Partial<Record<MetricKey, number>>; spread: number | null; has_data: boolean };
type Pattern = { name: string; posts: number; views: number | null; spread: number | null; enough: boolean };
const RANGES = [["7", "7 days"], ["28", "28 days"], ["90", "90 days"], ["all", "All"]] as const;

export default function Numbers() {
  const { data: rows, error, reload: again } = useGet<MetricRow[]>("/metrics"), { parts, query } = useRoute();
  const { data: sum } = useGet<{ performance: Perf[]; patterns: { platform: Pattern[]; territory: Pattern[] } }>("/summary");
  const range = RANGES.find(([v]) => v === query.get("days"))?.[0] ?? "28", now = today(), keep = range === "28" ? "" : `?days=${range}`;
  const real = useMemo(() => best(rows ?? []), [rows]);
  if (error && !rows) return <Problem retry={again}>{error}</Problem>;
  if (!rows) return <Bones n={3} h={200} />;
  const first = real[0]?.on ?? addDays(now, -27), from = range === "all" ? (first < addDays(now, -6) ? first : addDays(now, -6)) : addDays(now, 1 - Number(range)), get = (k: MetricKey) => read(real, k, from, now);
  const last = real.at(-1)?.on, open = parts[1], have = KEYS.map((k) => [k, get(k)] as const).filter((x): x is readonly [MetricKey, Read] => !!x[1]), missing = KEYS.filter((k) => !get(k)), drawn = have.filter(([, r]) => r.points.length > 1), single = have.filter(([, r]) => r.points.length < 2);
  const guesses = rows.filter((r) => !REAL.includes(r.source));
  return <div className="n-page">
    <Head title="Numbers" actions={<><Link className="btn" to={`/numbers/add?how=file${range === "28" ? "" : `&days=${range}`}`}><FileUp aria-hidden />Import a file</Link><Link className="btn main-action" to={`/numbers/add${keep}`}><Plus aria-hidden />Add numbers</Link></>}>
      {last ? `The newest number is from ${relative(last).toLowerCase() === "today" ? "today" : short(last)}${daysBetween(last, now) > 1 ? `, ${daysBetween(last, now)} days ago` : ""}.` : "Nothing has been measured yet."}
    </Head>
    <div className="stack" style={{ gap: 16 }}>
      <div className="n-top"><Segmented label="Dates to show" value={range} options={RANGES} onChange={(v) => go(`/numbers${v === "28" ? "" : `?days=${v}`}`, true)} /><span className="soft">{short(from)} to {short(now)}</span></div>
      <DayOne get={get} />
      <Funnel get={get} keep={keep} />
      <div className="n-two"><Keeping get={get} /><Sharing get={get} keep={keep} /></div>
      <section className="stack" style={{ marginTop: 16, gap: 16 }}><h2>Each number, day by day</h2>
        {!have.length && <div className="card"><Empty title="Nothing in these dates" action={last ? <Button onClick={() => go("/numbers?days=all", true)}>Show everything</Button> : <Link className="btn main-action" to="/numbers/add">Add numbers</Link>}>{last ? `The newest number is from ${full(last)}.` : "Type in a few from App Store Connect or PostHog to start."}</Empty></div>}
        {drawn.length > 0 && <div className="n-grid">{drawn.map(([k, r]) => <MetricCard key={k} k={k} r={r} from={from} to={now} all={real} days={range} keep={keep} />)}</div>}
        {have.length > 0 && <div className="card">
          {single.length > 0 && <><p className="soft" style={{ maxWidth: "62ch" }}>{drawn.length ? "These have" : "Every number here has"} one figure so far, so there’s nothing to draw. Read them again next week and charts appear.</p>
            <div className="n-singles">{single.map(([k, r]) => <Link key={k} to={`/numbers/${k}${keep}`}><b>{METRICS[k].label}</b><span className="big">{number(r.value)}{unit(k)}</span><SourceTag source={r.source} /><span className="soft small">{when(r)}</span></Link>)}</div></>}
          {missing.length > 0 && <details className={single.length ? "n-missing" : ""}><summary>{plural(missing.length, "number")} not recorded in these dates</summary><ul>{missing.map((k) => <li key={k}><Link className="btn sm" to={`/numbers/add?key=${k}${range === "28" ? "" : `&days=${range}`}`}>Add</Link><div><b>{METRICS[k].label}</b><p className="soft small">{PLAIN[k]}</p></div></li>)}</ul></details>}</div>}
      </section>
      <Posts perf={sum?.performance} patterns={sum?.patterns} />
      <Campaigns perf={sum?.performance} real={real} />
      {guesses.length > 0 && <section className="card n-guess"><h2>Guesses and examples</h2><p className="soft" style={{ margin: "4px 0 12px" }}>Kept apart. None of these are in any number above.</p><PointTable rows={guesses} named /></section>}
      <Sources />
    </div>
    {open === "add" || (!open && query.has("add")) ? <AddSheet close={() => go(`/numbers${keep}`)} rows={rows} real={real} /> : open && open in METRICS ? <Detail k={open as MetricKey} rows={rows} real={real} from={from} to={now} close={() => go(`/numbers${keep}`)} /> : null}
  </div>;
}

// ── Day one ──
function DayOne({ get }: { get: (k: MetricKey) => Read | null }) {
  const { data: s } = useGet<Status>("/status"), all = get("installs"), made = get("activated"), pair = all && made ? within(all, made) : null, fair = !!pair && pair.a > 0 && pair.b <= pair.a, group = all ?? made;
  // The form opens on the dates the other number already has, so the two can be compared
  const add = (k: MetricKey, like: Read | null) => `/numbers?add=${k}${like ? `&on=${like.to}&covers=${daysBetween(like.from, like.to) + 1}` : ""}`;
  return <section className={`card n-day ${fair ? "on" : ""}`} aria-labelledby="n-day"><h2 id="n-day">The first day</h2>
    {fair ? <div className="n-day-in"><div><p className="n-huge"><span className="num">{number(pair.b)} of {number(pair.a)}</span> new people made a counter on day one</p><p className="n-day-foot">{pct(pair.b / pair.a)} over the same {plural(pair.days, "day")}, to {short(pair.to)}.{pair.a < 100 && ` With ${number(pair.a)} people, one person is ${number(100 / pair.a)} points.`}{pair.a > pair.b && ` The other ${number(pair.a - pair.b)} only saw an empty app.`}</p></div>
      <div className="stack"><Share part={pair.b / pair.a} label={`${pair.b} of ${pair.a}`} /><div className="row wrap"><SourceTag source={weaker(all!, made!)} /><Link className="btn sm" to="/numbers/activated">See each day</Link></div></div></div>
    : <div className="n-day-in"><div><p className="n-lead">{pair ? (pair.a === 0 ? "No new installs in these dates, so there’s no first day to look at." : `${number(pair.b)} first counters but only ${number(pair.a)} installs over the same days, so one of the two is wrong.`) : all && made ? "New installs and first counters cover different dates." : all ? `${number(all.value)} new ${all.value === 1 ? "person" : "people"}. Nobody knows how many made a counter.` : made ? `${plural(made.value, "new person", "new people")} made a counter on day one. Out of how many isn’t known.` : "Nobody knows how many new people make a counter."}</p>
        <p className="soft" style={{ marginTop: 8 }}>{all && made && !pair ? `Installs: ${when(all)}. First counters: ${when(made)}. A share only means something when both cover the same days.` : "It’s the number to fix first: a person who makes no counter on day one has nothing to come back to, however they found the app."}</p>
        {group && !(all && made && pair) && <div className="row wrap" style={{ marginTop: 10 }}><SourceTag source={group.source} /><span className="soft small">{when(group)}</span></div>}</div>
      <div className="stack">{s?.posthog.ready ? <p className="soft">PostHog is connected. Use Sync now under “Where numbers come from”, further down.</p> : <details><summary>How to read it off PostHog</summary><ol className="stack tight"><li>New insight, then Funnel.</li><li>First step: <code>app_installed</code>. Second step: <code>event_created</code>. That’s PostHog’s name for a saved counter.</li><li>Set the conversion window to 1 day.</li><li>Filter by <code>build_type</code> equals <code>appstore</code>, or your own test builds count too.</li><li>{all && !made ? `Set the dates to ${all.from === all.to ? short(all.to) : `${short(all.from)} to ${short(all.to)}`}, the same as the installs you have.` : "Pick the dates, and use the same ones for both numbers."}</li><li>The people at the second step are this number. The first step is new installs.</li></ol><p className="soft small" style={{ marginTop: 8 }}>PostHog counts 24 hours from the install here, not the calendar day. Close enough to act on.</p></details>}
        <div className="row wrap">{(!made || all) && <Link className="btn main-action" to={add("activated", all)}>Add first counters</Link>}{!all && <Link className="btn" to={add("installs", made)}>Add new installs</Link>}</div></div></div>}
  </section>;
}
const weaker = (...rs: Read[]) => REAL.filter((x) => rs.some((r) => r.source === x)).at(-1)!;

// ── From a view to a share ──
const STEPS: { key: MetricKey; name: string; what: string; next?: (a: number, b: number) => ReactNode; never?: string }[] = [
  { key: "views", name: "Saw a post", what: "Views on social posts", next: (a, b) => <><b>{number(Math.round((b / a) * 1000))}</b> page views for every 1,000 post views, though not all of them came from posts</> },
  { key: "page_views", name: "Opened the App Store page", what: "Product page views", next: (a, b) => <><b>{pct(b / a)}</b> of page views became a download</> },
  { key: "downloads", name: "Downloaded it", what: "First-time downloads", next: (a, b) => <><b>{pct(b / a)}</b> of downloads were opened and reported in</> },
  { key: "installs", name: "Opened it for the first time", what: "New installs seen by PostHog", never: "No percentage here on purpose. The next number includes people who installed long before these dates." },
  { key: "active_users_30d", name: "Used it", what: "Active people, 30 days", next: (a, b) => <><b>{number((b / a) * 100)}</b> cards shared for every 100 active people</> },
  { key: "shares", name: "Shared a card", what: "Cards sent or saved" },
];
function Funnel({ get, keep }: { get: (k: MetricKey) => Read | null; keep: string }) {
  const reads = STEPS.map((s) => get(s.key)), max = Math.max(0, ...reads.map((r) => r?.value ?? 0)), gaps = STEPS.filter((_, i) => !reads[i]), top = gaps.filter((s) => ["views", "page_views", "downloads"].includes(s.key));
  const low = list(gaps.map((s) => s.what.toLowerCase()));
  return <section className="card" aria-labelledby="n-funnel"><h2 id="n-funnel" className="soft" style={{ fontSize: 14, letterSpacing: 0 }}>From a view to a share</h2>
    <p className="n-lead" style={{ marginTop: 6 }}>{gaps.length === STEPS.length ? "None of the six steps has a number in these dates." : gaps.length ? <>{top.length === 3 ? "You can see people using Sinced, but not how they find it." : `${gaps.length === 1 ? "One step is" : `${gaps.length} steps are`} still dark.`}</> : "Every step has a number."}</p>
    {gaps.length > 0 && <p className="soft" style={{ marginTop: 6, maxWidth: "62ch" }}>Missing: {low}. {top.some((s) => s.key !== "views") && "App Store Connect has the page views and downloads, under Analytics."}</p>}
    <div className="n-funnel" role="list">{STEPS.map((s, i) => { const r = reads[i], n = reads[i + 1], after = STEPS[i + 1], pair = r && n ? together(r, n) : null;
      return <div role="listitem" key={s.key}><div className="n-step"><div><b>{s.name}</b><div className="soft small">{s.what}</div></div>
        <div className="n-bar">{r ? <><i style={{ width: `${max ? (r.value / max) * 72 : 0}%` }} /><span className="big">{number(r.value)}</span></> : <div className="n-none"><span>No number</span><Link className="btn sm plain" to={`/numbers/add?key=${s.key}${keep.replace("?", "&")}`}>Add</Link></div>}</div>
        <div className="n-src">{r && <><SourceTag source={r.source} /><span className="soft small">{when(r)}</span></>}</div></div>
        {after && r && n && <div className="n-link"><p>{s.never ? s.never : !pair ? `These two cover different dates (${when(r)}, and ${when(n)}), so a percentage would mislead.` : pair.a === 0 ? "Nothing to work a share out from: the first number is zero." : pair.b > pair.a && s.key !== "active_users_30d" ? `More at the second step than the first over the same ${plural(pair.days, "day")}. The two sources count differently, so no percentage.` : <>{s.next!(pair.a, pair.b)}, {number(pair.b)} against {number(pair.a)} over the same {plural(pair.days, "day")}.{pair.a < 100 && " A small number: a few people either way would change it a lot."}</>}</p></div>}
      </div>; })}</div>
  </section>;
}
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

function Fact({ value, source, children, foot, part }: { value: string; source: Source; children: ReactNode; foot?: ReactNode; part?: number }) {
  return <div className="n-fact"><div className="row wrap"><span className="big">{value}</span><SourceTag source={source} /></div><p>{children}</p>{part !== undefined && <Share part={part} label={value} />}{foot && <p className="soft small">{foot}</p>}</div>;
}
function Keeping({ get }: { get: (k: MetricKey) => Read | null }) {
  const active = get("active_users_30d"), back = get("returned_30d"), widget = get("widget_share"), made = get("counters_created"), miles = get("milestones"), same = active && back && active.to === back.to && active.value > 0;
  return <section className="card"><h2>Do people keep it?</h2>
    {back && (same ? <Fact value={`${number(back.value)} of ${number(active.value)}`} source={back.source} part={back.value / active.value} foot={`${pct(back.value / active.value)}, ${when(back)}.${active.value < 100 ? ` With ${number(active.value)} people, one person is ${number(100 / active.value)} points.` : ""}`}>active people came back on another day.</Fact> : <Fact value={number(back.value)} source={back.source} foot={`${when(back)}. ${active ? "Active people was read on a different date, so there’s no share to show." : "Add active people for the same date to see the share."}`}>people came back on another day.</Fact>)}
    {widget && <Fact value={`${number(widget.value)}%`} source={widget.source} part={widget.value / 100} foot={`${when(widget)}.`}>of active people have a Sinced widget. It’s the app’s best reason to be remembered.</Fact>}
    {made && <Fact value={number(made.value)} source={made.source} foot={`${when(made)}.${made.note ? ` ${made.note}` : ""}`}>counters made.</Fact>}
    {miles && <Fact value={number(miles.value)} source={miles.source} foot={`${when(miles)}.`}>milestones reached. Each one is a reason to share.</Fact>}
    {!back && !widget && !made && !miles && <Empty title="Not measured in these dates" action={<Link className="btn" to="/numbers/add?key=returned_30d">Add these numbers</Link>}>PostHog knows who comes back, who has a widget and how many counters get made.</Empty>}
  </section>;
}
function Sharing({ get, keep }: { get: (k: MetricKey) => Read | null; keep: string }) {
  const opened = get("shares_opened"), sent = get("shares"), visits = get("referral_visits"), a = opened && sent ? together(opened, sent) : null, b = sent && visits ? together(sent, visits) : null;
  return <section className="card"><h2>Does it spread by itself?</h2>
    {!opened && !sent && !visits ? <><p className="soft" style={{ margin: "8px 0 16px" }}>Nobody knows yet. An app spreads when a shared card brings back a new person, and none of those three numbers are here.</p>
      <ul className="stack tight" style={{ listStyle: "none", padding: 0 }}>{(["shares_opened", "shares", "referral_visits"] as MetricKey[]).map((k) => <li key={k} className="n-source"><b>{METRICS[k].label}</b><Link className="btn sm" to={`/numbers/add?key=${k}${keep.replace("?", "&")}`}>Add</Link><p className="soft small">{PLAIN[k]}</p></li>)}</ul></> : <>
      {opened && <Fact value={number(opened.value)} source={opened.source} foot={`${when(opened)}.`}>times someone opened the share sheet.</Fact>}
      {sent && <Fact value={number(sent.value)} source={sent.source} part={a && a.a >= a.b && a.a ? a.b / a.a : undefined} foot={a && a.a ? `${pct(a.b / a.a)} of the times the sheet opened, over the same ${plural(a.days, "day")}.` : `${when(sent)}.`}>cards shared.</Fact>}
      {visits && <Fact value={number(visits.value)} source={visits.source} foot={b && b.a ? `${number(b.b / b.a)} visits for each card shared. The higher this goes, the more the app spreads by itself.` : `${when(visits)}.`}>visits from shared links.</Fact>}
      {!visits && <p className="soft" style={{ paddingTop: 12 }}>The last link is missing: whether anyone follows a shared card back. <Link to="/numbers/add?key=referral_visits">Add visits from shared links</Link></p>}</>}
  </section>;
}

// ── One metric ──
function MetricCard({ k, r, from, to, all, days, keep }: { k: MetricKey; r: Read; from: string; to: string; all: MetricRow[]; days: string; keep: string }) {
  const n = days === "all" ? 0 : Number(days), before = n && !r.total && METRICS[k].sum ? read(all, k, addDays(from, -n), addDays(from, -1)) : null;
  const fair = before && !before.total && Math.min(before.perDay.size, r.perDay.size) / Math.max(before.perDay.size, r.perDay.size) >= 0.8, diff = fair ? r.value - before.value : null;
  return <article className="card n-metric"><h3><Link to={`/numbers/${k}${keep}`}>{METRICS[k].label}</Link></h3>
    <div className="row wrap"><span className="big">{number(r.value)}{unit(k)}</span><SourceTag source={r.source} /></div>
    <span className="soft small">{when(r)}{diff !== null && `, ${diff === 0 ? "same as" : `${number(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than`} the ${n} days before`}</span>
    <Series points={r.points} from={from} to={to} label={METRICS[k].label} kind={METRICS[k].sum && !r.total ? "bars" : "line"} suffix={unit(k)} />
  </article>;
}
function Detail({ k, rows, real, from, to, close }: { k: MetricKey; rows: MetricRow[]; real: MetricRow[]; from: string; to: string; close: () => void }) {
  const r = read(real, k, from, to), mine = rows.filter((x) => x.key === k), inside = mine.filter((x) => REAL.includes(x.source)), guesses = mine.filter((x) => !REAL.includes(x.source));
  const totals = r && !r.total ? inside.filter((x) => covers(x) > 1 && x.on >= from && x.on <= to).length : 0;
  return <Sheet title={METRICS[k].label} onClose={close} actions={<Link className="btn sm" to={`/numbers/add?key=${k}`}><Plus aria-hidden />Add</Link>}>
    <div className="stack loose n-page"><p className="soft" style={{ fontSize: 16 }}>{PLAIN[k]}</p>
      {r ? <div className="stack"><div className="row wrap"><span style={{ fontSize: 40, fontWeight: 600, letterSpacing: "-.03em", lineHeight: 1 }}>{number(r.value)}{unit(k)}</span><SourceTag source={r.source} /><span className="soft">{when(r)}</span></div>
        {r.points.length > 1 ? <div style={{ paddingTop: 36 }}><Series points={r.points} from={from} to={to} label={METRICS[k].label} kind={METRICS[k].sum && !r.total ? "bars" : "line"} suffix={unit(k)} h={220} /></div> : <p className="notice">{r.posts ? "This comes from readings on single posts." : "There’s only one reading in these dates, so there’s nothing to draw. Add another and a chart appears."}</p>}
        {totals > 0 && <p className="soft small">{plural(totals, "figure")} covering several days {totals === 1 ? "is" : "are"} listed below but not added in, or those days would count twice.</p>}</div> : <Empty title="Nothing in these dates">{inside.length ? "Older numbers are listed below." : "Add one by hand or import a file."}</Empty>}
      <PointTable title="Every number, and where it came from" rows={[...inside].reverse()} />
      <PointTable title="Guesses and examples, never in the total" rows={[...guesses].reverse()} />
    </div></Sheet>;
}
const post = (rows: Partial<MetricRow>[]) => api<MetricRow[]>("/metrics", "POST", rows.map(({ id: _, ...r }) => r));
function PointTable({ rows, named, title }: { rows: MetricRow[]; named?: boolean; title?: string }) {
  const [all, setAll] = useState(false), titles = useList("content").data, shown = all ? rows : rows.slice(0, 20), [gone, setGone] = useState<MetricRow | null>(null);
  // Undo sits beside the row that went, so several can be tidied without chasing toasts
  const remove = async (r: MetricRow) => { try { await api(`/metrics/${r.id}`, "DELETE"); setGone(r); reload(); } catch (e) { say(e); } };
  const back = async () => { if (gone) try { await post([gone]); setGone(null); reload(); } catch (e) { say(e); } };
  if (!rows.length && !gone) return null;
  return <section>{title && <h3>{title}</h3>}{gone && <div className="notice" role="status" style={{ marginTop: 10, alignItems: "center" }}><span className="grow">Deleted {number(gone.value)}{unit(gone.key)} from {short(gone.on)}.</span><Button sm onClick={back}>Undo</Button></div>}<div className="scroll-x" hidden={!rows.length}><table className="table n-table"><thead><tr><th>Date</th>{named && <th>What</th>}<th className="r">Number</th><th>Source</th><th style={{ width: "40%" }}>Note</th><th><span className="vh">Change</span></th></tr></thead><tbody>
    {shown.map((r) => <tr key={r.id}><td style={{ whiteSpace: "nowrap" }}>{short(r.on)}{r.on.slice(0, 4) !== today().slice(0, 4) && ` ${r.on.slice(0, 4)}`}</td>{named && <td><b>{METRICS[r.key].label}</b></td>}<td className="r">{number(r.value)}{unit(r.key)}</td><td><SourceTag source={r.source} /></td>
      <td className="soft small" style={{ minWidth: 140 }}>{r.content_id && <Link to={`/content/${r.content_id}`}>{titles?.find((c) => c.id === r.content_id)?.title ?? "A deleted post"}</Link>} {r.note}</td>
      <td>{r.source === "connected" ? <span className="soft small" title="The next sync would bring it back">Synced</span> : <div className="row" style={{ gap: 0 }}><Link className="btn plain icon sm" aria-label={`Change ${short(r.on)}`} title="Change" to={`/numbers/add?key=${r.key}&from=${r.id}`}><Pencil aria-hidden /></Link><Button icon sm kind="plain" aria-label={`Delete ${short(r.on)}`} onClick={() => remove(r)}><Trash2 aria-hidden /></Button></div>}</td></tr>)}</tbody></table></div>
    {rows.length > 20 && !all && <Button sm kind="plain" onClick={() => setAll(true)}>Show all {rows.length}</Button>}</section>;
}

// ── Posts and campaigns ──
function Posts({ perf, patterns }: { perf?: Perf[]; patterns?: { platform: Pattern[]; territory: Pattern[] } }) {
  if (!perf) return <Bones n={1} />;
  const read = perf.filter((p) => p.has_data).sort((a, b) => (b.spread ?? -1) - (a.spread ?? -1)), waiting = perf.filter((p) => !p.has_data);
  const rows = (ps: Pattern[], names: Record<string, string>) => ps.map((p) => ({ key: p.name, name: names[p.name] ?? p.name, value: p.spread, faded: !p.enough, note: p.enough ? plural(p.posts, "post") : `${plural(p.posts, "post")}, an anecdote` }));
  return <section className="card"><h2>How posts did</h2>
    {!perf.length ? <p className="soft" style={{ marginTop: 8 }}>Nothing is published yet. Once a post is out, its views, saves and sends go here. It takes three posts of a kind before anything counts as a pattern. <Link to="/content">See what’s in the bank</Link></p> : <>
      <p className="soft" style={{ margin: "4px 0 12px", maxWidth: "70ch" }}>Passed on is saves plus sends, as a share of the people who saw it. It’s the best early sign a post will reach strangers.</p>
      {read.length > 0 && <div className="scroll-x"><table className="table n-table"><thead><tr><th>Post</th><th>Out</th><th className="r">Views</th><th className="r">Saves</th><th className="r">Sends</th><th className="r">Link taps</th><th className="r">Passed on</th><th /></tr></thead><tbody>{read.map((p) => <tr key={p.id}><td style={{ minWidth: 200 }}><Link to={`/content/${p.id}`}><b>{p.title}</b></Link><div className="soft small">{PLATFORMS[p.platform]}</div></td><td style={{ whiteSpace: "nowrap" }}>{p.published_on ? short(p.published_on) : "?"}</td>
        {[p.numbers.views ?? p.numbers.reach, p.numbers.saves, p.numbers.sends, p.numbers.link_taps].map((n, i) => <td className="r" key={i}>{n === undefined ? <span className="soft">–</span> : number(n)}</td>)}<td className="r"><b>{p.spread === null ? "–" : pct(p.spread)}</b></td><td><Link className="btn sm plain" to={`/numbers/add?post=${p.id}`}>Update</Link></td></tr>)}</tbody></table></div>}
      {waiting.length > 0 && <div className="notice" style={{ marginTop: 12, display: "grid" }}><b>{plural(waiting.length, "published post")} without numbers</b>{waiting.slice(0, 8).map((p) => <div className="row between" key={p.id}><span className="clip">{p.title}</span><Link className="btn sm" to={`/numbers/add?post=${p.id}`}>Add numbers</Link></div>)}</div>}
      {read.length > 0 && patterns && <div className="n-two" style={{ marginTop: 28, gap: 32 }}><div className="stack"><h3>Passed on, by format</h3><Rows rows={rows(patterns.platform, PLATFORMS)} format={pct} /></div><div className="stack"><h3>Passed on, by theme</h3><Rows rows={rows(patterns.territory, TERRITORIES)} format={pct} /></div></div>}
      {read.length > 0 && patterns && ![...patterns.platform, ...patterns.territory].some((p) => p.enough) && <p className="notice" style={{ marginTop: 16 }}>No kind of post has three results yet, so none of this is a pattern. Grey bars are anecdotes.</p>}</>}
  </section>;
}
function Campaigns({ perf, real }: { perf?: Perf[]; real: MetricRow[] }) {
  const camps = useList("campaign").data, now = today();
  if (!camps || !perf) return null;
  const run = camps.filter((c) => c.starts && c.starts <= now && ["live", "done"].includes(campaignStatus(c, now))).sort((a, b) => b.starts!.localeCompare(a.starts!)), next = camps.filter((c) => campaignStatus(c, now) === "planned" && c.starts && c.starts > now).sort((a, b) => a.starts!.localeCompare(b.starts!))[0];
  return <section className="card"><h2>How campaigns did</h2>
    {!run.length ? <p className="soft" style={{ marginTop: 8 }}>No campaign has started yet.{next && <> “<Link to={`/campaigns/${next.id}`}>{next.name}</Link>” starts {short(next.starts!)}. Record downloads for the weeks before it, or there’ll be nothing to compare with.</>}</p>
    : <div className="scroll-x"><table className="table n-table"><thead><tr><th>Campaign</th><th className="r">Posts out</th><th className="r">Views</th><th className="r">Saves and sends</th><th className="r">Link taps</th><th className="r">Downloads during</th><th className="r">Same days before</th></tr></thead><tbody>{run.map((c) => {
      const ps = perf.filter((p) => p.campaign_id === c.id), got = ps.filter((p) => p.has_data), add = (f: (p: Perf) => number | undefined) => { const v = got.map(f).filter((n) => n !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
      const end = c.ends && c.ends < now ? c.ends : now, len = daysBetween(c.starts!, end) + 1, dur = read(real, "downloads", c.starts!, end), pre = read(real, "downloads", addDays(c.starts!, -len), addDays(c.starts!, -1));
      const cell = (n: number | null | undefined) => <td className="r">{n === null || n === undefined ? <span className="soft">–</span> : number(n)}</td>;
      return <tr key={c.id}><td style={{ minWidth: 200 }}><Link to={`/campaigns/${c.id}`}><b>{c.name}</b></Link><div className="row small soft" style={{ marginTop: 4 }}><StatusTag status={campaignStatus(c, now)} />{short(c.starts!)} to {short(end)}</div></td><td className="r">{ps.length}{got.length < ps.length && <div className="soft small">{got.length} with numbers</div>}</td>{cell(add((p) => p.numbers.views ?? p.numbers.reach))}{cell(add((p) => (p.numbers.saves === undefined && p.numbers.sends === undefined ? undefined : (p.numbers.saves ?? 0) + (p.numbers.sends ?? 0))))}{cell(add((p) => p.numbers.link_taps))}{cell(dur && !dur.total ? dur.value : null)}{cell(pre && !pre.total ? pre.value : null)}</tr>; })}</tbody></table></div>}
    {run.length > 0 && <p className="soft small" style={{ marginTop: 10 }}>Downloads during a campaign happened at the same time as it, which isn’t proof it caused them.</p>}
  </section>;
}

// ── Where numbers come from ──
function Sources() {
  const { data: s, error, reload: again } = useGet<Status>("/status"), [busy, setBusy] = useState("");
  const sync = async (name: string, label: string) => { setBusy(name); try { const r = await api<{ rows: number }>(`/sync/${name}`, "POST"); toast(r.rows ? `${label}: ${plural(r.rows, "number")} brought in` : `${label} answered, with nothing new`); reload(); void refresh("/status"); } catch (e) { say(e); } finally { setBusy(""); } };
  const row = (name: string, key: string, label: string, what: string, ready: boolean, lacks: string, last: string | null) => <div className="n-source" key={key}><div className="row wrap"><h3>{label}</h3><span className="chip"><i className="dot" style={{ background: ready ? "var(--green)" : "var(--outline)" }} />{ready ? "Connected" : "Not connected"}</span></div>
    {ready ? <Button sm disabled={!!busy} onClick={() => sync(name, label)}><RefreshCw aria-hidden />{busy === name ? "Syncing" : "Sync now"}</Button> : <Link className="btn sm" to="/settings">Connect</Link>}<p className="soft small">{ready ? `${what} ${last ? `Last synced ${relative(last.slice(0, 10)).toLowerCase()}.` : "Never synced."}` : lacks}</p></div>;
  return <section className="card"><h2 style={{ marginBottom: 6 }}>Where numbers come from</h2>
    {error && !s ? <Problem retry={again}>{error}</Problem> : !s ? <Bones n={2} h={48} /> : <>
      {row("posthog", "ph", "PostHog", "Installs, active people, widgets, counters, shares and tips for the last 90 days.", s.posthog.ready, "Would bring in installs, active people, widgets, counters and shares by itself. Needs a personal API key.", s.posthog.last)}
      {row("sales", "asc", "App Store Connect", "Daily downloads for the last 30 days. Apple finishes each day the next morning.", s.app_store.key && s.app_store.vendor, s.app_store.key ? "The key is in. It still needs your vendor number to fetch downloads." : "Would bring in daily downloads by itself. Impressions and page views still come from a file, because Apple doesn’t offer them this way.", s.app_store.last_sales)}
      <div className="n-source"><h3>Files</h3><Link className="btn sm" to="/numbers/add?how=file"><FileUp aria-hidden />Import a file</Link><p className="soft small">Anything with a date in the first column: App Store Connect, Instagram, TikTok, or your own sheet.</p></div>
      <div className="n-source"><h3>By hand</h3><Link className="btn sm" to="/numbers/add"><Plus aria-hidden />Add numbers</Link><p className="soft small">Read them off a dashboard and type them in. Once a week is enough.</p></div></>}
  </section>;
}

// ── Adding ──
function AddSheet({ close, rows, real }: { close: () => void; rows: MetricRow[]; real: MetricRow[] }) {
  const { query } = useRoute(), how = query.get("how") === "file" ? "file" : "hand", to = (h: string) => { const q = new URLSearchParams(query), k = q.get("add"); q.delete("add"); if (k && k in METRICS) q.set("key", k); h === "file" ? q.set("how", "file") : q.delete("how"); go(`/numbers/add${q.size ? "?" + q : ""}`, true); };
  return <Sheet title="Add numbers" onClose={close}><div className="stack loose n-page"><div><Segmented label="How" value={how} options={[["hand", "By hand"], ["file", "From a file"]]} onChange={to} /></div>{how === "hand" ? <Hand key={(query.get("post") ?? "") + (query.get("from") ?? "")} close={close} rows={rows} /> : <FileImport close={close} rows={rows} real={real} />}</div></Sheet>;
}
const DRAFT = "growth.numbers.draft";
/** `covers` is empty until someone says what the numbers cover. A wrong guess here records a wrong number */
const SPANS = ["7", "28", "30", "90"];
const OURS = /^Total for the \d+ days to \d+ \p{L}+\.\s*/u;
type Draft = { on: string; covers: string; post: string; note: string; guess: boolean; vals: Partial<Record<MetricKey, string>> };
const parse = (s: string) => { const t = s.trim().replace(/[,\s%]/g, ""); return t === "" ? null : /^\d*\.?\d+$/.test(t) ? Number(t) : NaN; };
function Hand({ close, rows }: { close: () => void; rows: MetricRow[] }) {
  const { query } = useRoute(), content = useList("content").data, want = [query.get("key"), query.get("add")].find((k): k is MetricKey => !!k && k in METRICS), fix = rows.find((r) => r.id === query.get("from")), form = useRef<HTMLDivElement>(null);
  const [d, set] = useState<Draft>(() => {
    const blank: Draft = { on: today(), covers: "", post: query.get("post") ?? "", note: "", guess: false, vals: {} }, at = query.get("on"), like = { ...(at && /^\d{4}-\d{2}-\d{2}$/.test(at) && at <= today() ? { on: at } : {}), ...(/^[1-9]\d{0,2}$/.test(query.get("covers") ?? "") ? { covers: query.get("covers")! } : {}) };
    if (fix) return { on: fix.on, covers: METRICS[fix.key].sum && !fix.content_id ? String(covers(fix)) : "", post: fix.content_id ?? "", note: fix.note.replace(OURS, ""), guess: fix.source === "estimate", vals: { [fix.key]: String(fix.value) } };
    try { const s = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as Draft | null; if (s && !query.get("post")) return { ...blank, ...s, ...like, ...(want && METRICS[want].group !== "content" ? { post: "" } : {}) }; } catch {}
    return { ...blank, ...like };
  });
  const [busy, setBusy] = useState(false), up = (p: Partial<Draft>) => set((x) => ({ ...x, ...p }));
  useEffect(() => { if (fix || query.get("post")) return; try { Object.values(d.vals).some(Boolean) || d.note ? localStorage.setItem(DRAFT, JSON.stringify(d)) : localStorage.removeItem(DRAFT); } catch {} }, [d]);
  useEffect(() => { form.current?.querySelector<HTMLInputElement>(`[name="${want ?? (d.post ? "views" : "impressions")}"]`)?.focus(); }, []);
  const out = content?.filter((c) => c.status === "published" || c.id === d.post) ?? [], source: Source = d.guess ? "estimate" : fix && fix.source !== "estimate" ? fix.source : "manual";
  const entries = (Object.entries(d.vals) as [MetricKey, string][]).filter(([k]) => !d.post || METRICS[k].group === "content").map(([k, v]) => [k, parse(v)] as const).filter((x): x is readonly [MetricKey, number] => x[1] !== null), bad = entries.some(([, v]) => Number.isNaN(v)), future = d.on > today();
  // Levels, like followers, are read on a day. Only counts need to say how many days they add up
  const span = Number(d.covers), adds = !d.post && entries.some(([k]) => METRICS[k].sum), unsaid = adds && !span, noted = Number(/\b(\d{1,3}) days to\b/i.exec(d.note)?.[1] ?? 0), clash = adds && !!span && !!noted && noted !== span;
  const blocked = busy || !entries.length || bad || future || unsaid || clash, stretch = span > 1 ? `${short(addDays(d.on, 1 - span))} to ${short(d.on)}` : short(d.on);
  const old = (k: MetricKey) => rows.find((r) => r.on === d.on && r.key === k && r.source === source && (r.content_id ?? "") === d.post);
  const save = async () => {
    setBusy(true);
    const note = (k: MetricKey) => (span > 1 && METRICS[k].sum && !d.post && !noted ? `Total for the ${span} days to ${short(d.on)}.${d.note ? " " + d.note : ""}` : d.note);
    const before = entries.map(([k]) => old(k)).filter((r): r is MetricRow => !!r), moved = fix && (fix.on !== d.on || fix.source !== source || (fix.content_id ?? "") !== d.post) ? fix : null;
    try {
      const made = await post(entries.map(([key, value]) => ({ on: d.on, key, value, source, note: note(key), content_id: d.post || null })));
      if (moved) await api(`/metrics/${moved.id}`, "DELETE");
      localStorage.removeItem(DRAFT); reload(); close();
      toast(`${plural(made.length, "number")} added for ${short(d.on)}`, { label: "Undo", do: async () => { try { for (const m of made) await api(`/metrics/${m.id}`, "DELETE"); const back = [...before, ...(moved ? [moved] : [])]; if (back.length) await post(back); reload(); } catch (e) { say(e); } } });
    } catch (e) { say(e); setBusy(false); }
  };
  const groups = d.post ? GROUPS.filter(([g]) => g === "content") : GROUPS;
  return <form className="stack loose" onSubmit={(e) => { e.preventDefault(); if (!blocked) void save(); }}>
    <div className="n-form"><Field label={d.post ? "Read on" : "Up to and including"} hint={future ? "That’s in the future" : undefined} bad><input className="input" type="date" max={today()} value={d.on} onChange={(e) => e.target.value && up({ on: e.target.value })} /></Field>
      {!d.post && <Select label="Each number adds up" value={d.covers} options={[["", "Choose how many days"], ["1", "That one day"], ...SPANS.map((n) => [n, `${n} days up to it`] as const), ...(["", "1", ...SPANS].includes(d.covers) ? [] : [[d.covers, `${d.covers} days up to it`] as const])]} onChange={(v) => up({ covers: v })} />}
      <Select label="About" value={d.post} options={[["", "Sinced as a whole"], ...out.map((c) => [c.id, `Post: ${c.title}`] as const)]} onChange={(p) => up({ post: p })} /></div>
    {d.post && <p className="notice">Type the post’s total so far, as its app shows it today. The latest reading is the one that counts.</p>}
    {!d.post && (span > 1 ? <p className="notice">Saved as one figure for {stretch}. It won’t be drawn as if it all happened on {short(d.on)}.</p> : !span && <p className="notice">Dashboards usually show 30 or 90 days at once. Check which dates yours is set to, and choose the same here. Followers, active people and other “right now” numbers don’t need it.</p>)}
    <div ref={form} className="stack loose">{groups.map(([g, name]) => <fieldset className="n-set" key={g}><legend className="n-legend">{d.post ? "Numbers on this post" : name}</legend><div className="n-form">{KEYS.filter((k) => METRICS[k].group === g).map((k) => { const v = d.vals[k] ?? "", n = parse(v), was = old(k);
      return <Field key={k} label={METRICS[k].label} bad={Number.isNaN(n)} hint={Number.isNaN(n) ? "Numbers only" : was && n !== null && (was.value !== n || (METRICS[k].sum && !d.post && !!span && covers(was) !== span)) ? `Replaces ${number(was.value)}${METRICS[k].sum && !d.post ? `, for ${covers(was) > 1 ? `${covers(was)} days` : "one day"}` : ""}` : undefined}><input className="input" name={k} inputMode="decimal" autoComplete="off" title={PLAIN[k]} aria-invalid={Number.isNaN(n)} value={v} onChange={(e) => { const t = e.target.value; set((x) => ({ ...x, vals: { ...x.vals, [k]: t } })); }} /></Field>; })}</div></fieldset>)}</div>
    <Field label="Note" bad={clash} hint={clash ? `The note says ${noted} days, but you chose ${span === 1 ? "one day" : span}. Change one of them` : "Where you read it, or anything odd about that day"}><input className="input" value={d.note} maxLength={400} onChange={(e) => up({ note: e.target.value })} /></Field>
    <Check checked={d.guess} onChange={(guess) => up({ guess })}>This is a guess, not a reading. Keep it out of every total</Check>
    <div className="row n-foot"><Button kind="main" type="submit" disabled={blocked}>{entries.length ? `Add ${plural(entries.length, "number")}${adds && span ? ` for ${stretch}` : ""}` : "Add numbers"}</Button>{unsaid && <span className="small" style={{ color: "var(--red)" }} role="status">First choose how many days they add up.</span>}{entries.length > 0 && <Button kind="plain" onClick={() => up({ vals: {}, note: "" })}>Clear</Button>}</div>
  </form>;
}

type Preview = { columns: { name: string; key: MetricKey | null }[]; values: { on: string; key: MetricKey; value: number }[]; skipped: number; /** Values that aren’t a count, like n/a or 12% */ unread?: number };
function FileImport({ close, rows }: { close: () => void; rows: MetricRow[]; real: MetricRow[] }) {
  const [file, setFile] = useState<{ name: string; text: string; p: Preview } | null>(null), [err, setErr] = useState<string | null>(null), [over, setOver] = useState(false), [busy, setBusy] = useState(false), [paste, setPaste] = useState(""), pick = useRef<HTMLInputElement>(null);
  const see = (text: string, keys?: (MetricKey | null)[]) => api<Preview>(`/metrics/preview${keys ? `?keys=${keys.map((k) => k ?? "").join(",")}` : ""}`, "POST", text);
  const load = async (name: string, text: string) => {
    setErr(null); setFile(null); setBusy(true);
    try {
      if (!text.trim()) return setErr(`“${name}” is empty.`);
      if (/\0/.test(text.slice(0, 2000)) || text.startsWith("PK")) return setErr(`“${name}” isn’t a plain CSV file. In Excel or Numbers, export it as CSV and try that.`);
      const p = await see(text);
      if (!p.columns.length) return setErr(`Couldn’t find dates in “${name}”. The first column needs a date on every row, like 2026-12-22 or 12/22/26, with a heading above it.`);
      setFile({ name, text, p });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const take = async (f?: File | null) => { if (!f) return; if (f.size > 5e6) return setErr("That file is over 5 MB. Export a shorter stretch of dates."); await load(f.name, await f.text()); };
  const remap = async (i: number, key: MetricKey | "") => {
    if (!file) return;
    // Two columns can't both be the same number, so choosing one lets go of the other
    const keys = file.p.columns.map((c, j) => (j === i ? key || null : c.key === key ? null : c.key));
    try { setFile({ ...file, p: await see(file.text, keys) }); } catch (e) { say(e); }
  };
  const values = file ? file.p.values.filter((v) => v.on <= today()) : [], future = (file?.p.values.length ?? 0) - values.length, days = [...new Set(values.map((v) => v.on))].sort(), old = values.map((v) => rows.find((r) => r.on === v.on && r.key === v.key && r.source === "import" && !r.content_id)), changed = old.filter((r, i) => r && r.value !== values[i]!.value).length, used = file ? file.p.columns.filter((c) => c.key) : [];
  const save = async () => {
    if (!file) return; setBusy(true);
    try {
      const made: MetricRow[] = [], before = old.filter((r): r is MetricRow => !!r);
      for (let i = 0; i < values.length; i += 4000) made.push(...await post(values.slice(i, i + 4000).map((v) => ({ ...v, source: "import" as const, note: `From ${file.name}`.slice(0, 400) }))));
      reload(); close(); const had = new Set(before.map((r) => r.id)), fresh = made.filter((m) => !had.has(m.id));
      toast(`${plural(made.length, "number")} imported`, { label: "Undo", do: async () => { try { for (let i = 0; i < fresh.length; i += 20) await Promise.all(fresh.slice(i, i + 20).map((m) => api(`/metrics/${m.id}`, "DELETE"))); if (before.length) await post(before); reload(); } catch (e) { say(e); } } });
    } catch (e) { say(e); setBusy(false); }
  };
  return <div className="stack loose">
    <div className="n-drop" data-over={over} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}>
      <h3>{file ? file.name : "Drop a CSV file here"}</h3><p className="soft">{file ? "Drop another to replace it." : "The first column is a date. Each other column is a number. You’ll see what was understood before anything is saved."}</p>
      <Button disabled={busy} onClick={() => pick.current?.click()}><FileUp aria-hidden />{busy ? "Reading" : file ? "Choose another" : "Choose a file"}</Button><input ref={pick} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} /></div>
    {err && <Problem>{err}</Problem>}
    {file && <section className="stack"><h3>What was understood</h3>
      <div className="scroll-x"><table className="table n-table"><thead><tr><th>Column in the file</th><th>Goes in as</th><th className="r">Days</th><th className="r">Added up</th></tr></thead><tbody>{file.p.columns.map((c, i) => { const mine = values.filter((v) => c.key && v.key === c.key);
        return <tr key={i}><td><b>{c.name || "(no heading)"}</b></td><td><Select hideLabel label={`${c.name || `Column ${i + 2}`} goes in as`} value={c.key ?? ""} options={[["", "Leave out"], ...KEYS.map((k) => [k, METRICS[k].label] as const)]} onChange={(k) => void remap(i, k as MetricKey | "")} /></td><td className="r">{c.key ? mine.length : "–"}</td><td className="r">{!c.key ? "–" : METRICS[c.key].sum ? number(mine.reduce((n, v) => n + v.value, 0)) : <span className="soft small">Not added up</span>}</td></tr>; })}</tbody></table></div>
      {days.length > 0 && <p>{plural(days.length, "day")}, {full(days[0]!)}{days.length > 1 && ` to ${full(days.at(-1)!)}`}. <span className="soft">Dates like 12/8/26 are read as month first, the way Apple writes them, unless the file shows otherwise. Check that looks right.</span></p>}
      {file.p.skipped > 0 && <p className="notice">{plural(file.p.skipped, "row")} had no date and {file.p.skipped === 1 ? "was" : "were"} left out. Totals at the bottom of a file are usually the reason.</p>}
      {!!file.p.unread && <p className="notice bad">{plural(file.p.unread, "value")} couldn’t be read as a count, like “n/a” or “12%”, and {file.p.unread === 1 ? "was" : "were"} left out. Those days will have no number.</p>}
      {future > 0 && <p className="notice bad">{plural(future, "number")} dated in the future {future === 1 ? "was" : "were"} left out. The dates may be day first.</p>}
      {changed > 0 && <p className="notice">{plural(changed, "number")} imported before will be replaced.</p>}
      {!used.length && <p className="notice bad">None of these columns has a heading Sinced growth knows. Choose what each one is above.</p>}
      {values.length > 0 && <div className="row"><Button kind="main" disabled={busy} onClick={save}>Import {plural(values.length, "number")}</Button><Button kind="plain" onClick={() => setFile(null)}>Cancel</Button></div>}
    </section>}
    {!file && <><details><summary>Paste rows instead</summary><div className="stack" style={{ marginTop: 12 }}><Field label="Copied from a spreadsheet, headings included"><textarea className="input num" rows={5} value={paste} placeholder={"Date\tViews\tSaves\n2026-12-20\t410\t12"} onChange={(e) => setPaste(e.target.value)} /></Field><div className="row"><Button sm disabled={!paste.trim() || busy} onClick={() => load("Pasted rows", paste)}>Read these rows</Button><CopyButton text={"Date,Views,Likes,Saves,Shares,Link clicks\n"} label="Copy a heading row" /></div></div></details>
      <section className="stack"><h3>Getting the file from App Store Connect</h3><ol className="stack tight"><li>Sign in at <a href="https://appstoreconnect.apple.com" target="_blank" rel="noreferrer">appstoreconnect.apple.com<ArrowUpRight size={12} aria-hidden /></a> on a computer and open Analytics, then Sinced.</li><li>Open Metrics and choose one, like Impressions, Product Page Views or First-Time Downloads.</li><li>Set the dates you want and keep the view on days, not weeks or months.</li><li>Use the download button by the chart to save a CSV.</li><li>Do it again for each number, and drop them here one by one.</li></ol><p className="soft">Apple moves these buttons around, so the names may be slightly different. The file’s title lines at the top are fine: they’re skipped. In-app numbers come from PostHog instead.</p></section></>}
  </div>;
}
