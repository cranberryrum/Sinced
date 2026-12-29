// Today: what to do now, what's going stale, and whether it's working.
import { ArrowRight, Check as Tick } from "lucide-react";
import { useMemo, useState } from "react";
import { METRICS, PLATFORMS, type MetricKey, type Rec, type Source } from "../../../shared/schema.ts";
import { edit, say, useGet, useJob, useList } from "../api.ts";
import { daysBetween, full, midway, number, plural, relative, short, today } from "../dates.ts";
import { Link } from "../router.tsx";
import { Weekly } from "../weekly.tsx";
import { AIButton, Bones, Button, Counter, Empty, Head, Problem, SourceTag, StatusTag, toast, Working } from "../ui.tsx";
import "./today.css";

const VIDEO = ["reel", "tiktok", "short"];

type Total = { value: number; latest: string; days: number; source: Source; note: string; covers: number } | null;
export type Summary = {
  today: string; numbers: Record<MetricKey, { now: Total; before: Total }>; campaign: Rec<"campaign"> | null;
  today_content: Rec<"content">[]; overdue: Rec<"content">[]; upcoming: Rec<"content">[]; needs_numbers: { id: string; title: string; published_on: string }[];
  counts: Record<string, number>; running: Rec<"experiment">[]; next_experiment: Rec<"experiment"> | null; recommendations: Rec<"recommendation">[];
  log: { n: number; at: string; what: string; detail: string }[];
};
const KEYS: MetricKey[] = ["views", "page_views", "downloads", "installs", "activated", "active_users_30d"];
const since = (d: string | null | undefined) => (d ? Math.max(0, daysBetween(d, today())) : null);

export default function Today() {
  const { data: s, error, reload } = useGet<Summary>("/summary"), content = useList("content").data;
  const [all, setAll] = useState(false), job = useJob("briefing", reload), last = useMemo(() => (content ?? []).map((c) => c.published_on).filter(Boolean).sort().at(-1), [content]);
  if (error && !s) return <Problem retry={reload}>{error}</Problem>;
  if (!s) return <Bones n={3} h={180} />;

  const due = s.today_content.filter((c) => c.status !== "published"), piece = due[0] ?? null, recs = s.recommendations;
  // Something due today comes first. On a quiet day, the most useful job does
  const lead = piece ? null : recs[0], rest = lead ? recs.slice(1) : recs, next = s.upcoming[0];
  const c = s.campaign, starts = c?.starts && c.starts > s.today;
  const shown = KEYS.filter((k) => s.numbers[k].now), missing = KEYS.length - shown.length;
  const settle = (r: Rec<"recommendation">, status: "done" | "dismissed") => edit("recommendation", r.id, { status }).then(() => { reload(); toast(status === "done" ? "Done." : "Put away.", { label: "Undo", do: () => void edit("recommendation", r.id, { status: "open" }).then(reload, say) }); }, say);
  const blanks = piece && /\[FILL IN/.test(JSON.stringify([piece.hook, piece.beats, piece.caption, piece.cta]));
  return <>
    <Head title={full(s.today)} actions={<AIButton disabled={job.running} onClick={() => job.start("briefing", {})}>Review my week</AIButton>}>
      {c ? <>{starts ? `“${c.name}” starts ${midway(c.starts!)}.` : `“${c.name}”, day ${since(c.starts)! + 1} of ${daysBetween(c.starts!, c.ends!) + 1}.`} <Link to={`/campaigns/${c.id}`}>See the campaign</Link></> : "No campaign is running."}
    </Head>
    <div className="stack loose">
      <Weekly waiting={s.needs_numbers.length} />
      <Working job={job} label="Looking at everything" />
      {s.needs_numbers.map((x) => <div className="notice" key={x.id}><span className="grow">“{x.title}” has been out {plural(daysBetween(x.published_on, s.today), "day")}. Its numbers will say something now.</span><Link className="btn sm" to={`/content/${x.id}`}>Add its numbers</Link></div>)}
      <div className="t-hero">
        <section className="t-now" style={{ background: "var(--lilac)", color: "#2A1C57" }} aria-label="Do this first">
          {piece ? <>
            <div className="row between"><b>Post this today</b><span>{PLATFORMS[piece.platform]}</span></div>
            <blockquote>{piece.hook || piece.title}</blockquote>
            <p>{piece.concept}</p>
            {piece.beats.length > 0 && <ol className="t-beats">{piece.beats.slice(0, 3).map((b, i) => <li key={i}><span>{b.label}</span><span className="t-say">{b.say || b.show}</span></li>)}</ol>}
            <footer>{blanks || piece.status === "idea" ? <Link className="btn main-action" to={`/content/${piece.id}`}>Finish the script<ArrowRight aria-hidden /></Link> : <Link className="btn main-action" to={`/content/${piece.id}?shoot=1`}>{VIDEO.includes(piece.platform) ? "See how to film it" : "See how to post it"}<ArrowRight aria-hidden /></Link>}<StatusTag status={piece.status} />{due.length > 1 && <Link to="/calendar">{plural(due.length - 1, "more")} today</Link>}</footer>
          </> : lead ? <>
            <div className="row between"><b>Do this first</b>{lead.minutes && <span className="num">About {lead.minutes < 60 ? plural(lead.minutes, "minute") : plural(Math.round(lead.minutes / 30) / 2, "hour")}</span>}</div>
            <blockquote>{lead.title}</blockquote>
            <p>{lead.why}</p>
            {lead.action && <p className="t-step"><b>First step:</b> {lead.action}</p>}
            <footer>{lead.to ? <Link className="btn main-action" to={lead.to}>Start<ArrowRight aria-hidden /></Link> : <Button kind="main" className="btn main-action" onClick={() => settle(lead, "done")}><Tick aria-hidden />Done</Button>}{lead.to && <Button onClick={() => settle(lead, "done")}><Tick aria-hidden />Done</Button>}<Button kind="plain" onClick={() => settle(lead, "dismissed")}>Not for me</Button></footer>
          </> : <><blockquote>{next ? "Nothing due today." : "The calendar is empty."}</blockquote><p>{next ? `Next up is “${next.title}”, ${midway(next.scheduled_for!)}.` : "Pick something from the bank, or let the calendar fill itself."}</p><footer><Link className="btn main-action" to={next ? `/content/${next.id}` : "/calendar"}>{next ? "Open it" : "Plan the week"}<ArrowRight aria-hidden /></Link></footer></>}
        </section>
        <Counter pattern="Waves" n={since(last)} label={last ? "days since you last posted" : "Nothing posted yet"} />
      </div>

      <section className="card"><div className="row between"><h2>Is it working?</h2><Link to="/numbers">All numbers</Link></div>
        {shown.length > 0 && <div className="t-nums" style={{ marginTop: 10 }}>{shown.map((k) => { const { now, before } = s.numbers[k], diff = now && before && METRICS[k].sum && now.covers === before.covers ? now.value - before.value : null;
          return now && <div key={k}><span className="soft small">{METRICS[k].label}</span><span className="big num">{number(now.value)}</span><SourceTag source={now.source} /><span className="soft small">{now.covers > 1 ? `${now.covers} days to ${short(now.latest)}` : now.days === 1 ? `As of ${short(now.latest)}` : METRICS[k].sum ? "Last 28 days" : `Latest, ${short(now.latest)}`}{diff !== null && `, ${diff >= 0 ? "up" : "down"} ${number(Math.abs(diff))}`}</span></div>; })}</div>}
        {missing > 0 && <p className="soft" style={{ marginTop: 12 }}>Missing: {KEYS.filter((k) => !s.numbers[k].now).map((k) => METRICS[k].label.toLowerCase().replace("app store", "App Store")).join(", ")}. <Link to="/numbers?add=1">Add them</Link></p>}
      </section>

      <div className="t-grid">
        <section className="card"><h2 style={{ marginBottom: 8 }}>{lead ? "After that" : "Worth doing next"}</h2>
          {rest.length ? (all ? rest : rest.slice(0, 4)).map((r, i) => <details className="t-rec" key={r.id} open={i === 0}><summary><h3>{r.title}</h3></summary><div className="stack tight"><p className="soft">{r.why}</p>{r.action && <p><b>First step:</b> {r.action}</p>}
            {r.evidence.length > 0 && <div className="small soft"><p>Why we think so, with {r.confidence} confidence:</p><ul>{r.evidence.map((e, j) => <li key={j}>{e}</li>)}</ul></div>}
            <div className="row">{r.to && <Link className="btn sm" to={r.to}>Start</Link>}<Button sm onClick={() => settle(r, "done")}><Tick aria-hidden />Done</Button><Button sm kind="plain" onClick={() => settle(r, "dismissed")}>Not for me</Button></div></div></details>)
            : <Empty title="All clear">Ask for a review and the advisor will look for what matters most.</Empty>}
          {!all && rest.length > 4 && <Button kind="plain" onClick={() => setAll(true)}>Show all {rest.length}</Button>}
        </section>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card"><div className="row between" style={{ marginBottom: 6 }}><h2>Coming up</h2><Link to="/calendar">Calendar</Link></div>
            {s.overdue.length > 0 && <p className="notice" style={{ marginBottom: 10 }}><span className="grow">{plural(s.overdue.length, "piece")} went past {s.overdue.length === 1 ? "its" : "their"} day. No harm done.</span><Link to="/calendar">Move or let go</Link></p>}
            {s.upcoming.length ? s.upcoming.slice(0, 5).map((x) => <Link className="t-item" key={x.id} to={`/content/${x.id}`}><time dateTime={x.scheduled_for!}>{relative(x.scheduled_for!)}</time><b className="grow clip">{x.title}</b><StatusTag status={x.status} /></Link>) : <p className="soft">Nothing in the next seven days.</p>}
          </section>
          <section className="card"><div className="row between" style={{ marginBottom: 6 }}><h2>Experiments</h2><Link to="/experiments">All</Link></div>
            {s.running.map((e) => <Link className="t-item" key={e.id} to={`/experiments/${e.id}`}><b className="grow clip">{e.name}</b>{e.sample_needed ? <span className="soft num">{e.sample_so_far ?? 0} of {e.sample_needed}</span> : null}<StatusTag status="running" /></Link>)}
            {!s.running.length && <p className="soft">None running.{s.next_experiment && <> The strongest one waiting is <Link to={`/experiments/${s.next_experiment.id}`}>{s.next_experiment.name}</Link>.</>}</p>}
          </section>
        </div>
      </div>
    </div>
  </>;
}
