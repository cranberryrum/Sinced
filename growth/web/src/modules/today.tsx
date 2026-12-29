// Today: what to do now, what's going stale, and whether it's working.
import { ArrowRight, Check as Tick } from "lucide-react";
import { useMemo } from "react";
import { METRICS, PLATFORMS, type MetricKey, type Rec, type Source } from "../../../shared/schema.ts";
import { edit, say, useGet, useJob, useList } from "../api.ts";
import { daysBetween, full, midway, number, plural, relative, short, today } from "../dates.ts";
import { Link } from "../router.tsx";
import { AIButton, Bones, Button, Counter, Empty, Head, Problem, SourceTag, StatusTag, Working } from "../ui.tsx";
import "./today.css";

type Total = { value: number; latest: string; days: number; source: Source; note: string; covers: number } | null;
export type Summary = {
  today: string; numbers: Record<MetricKey, { now: Total; before: Total }>; campaign: Rec<"campaign"> | null;
  today_content: Rec<"content">[]; overdue: Rec<"content">[]; upcoming: Rec<"content">[]; needs_numbers: number;
  counts: Record<string, number>; running: Rec<"experiment">[]; next_experiment: Rec<"experiment"> | null; recommendations: Rec<"recommendation">[];
  log: { n: number; at: string; what: string; detail: string }[];
};
// Change this when a new version goes live
const RELEASED = { version: "2.1", on: "2026-12-08" };
const since = (d: string | null | undefined) => (d ? Math.max(0, daysBetween(d, today())) : null);

export default function Today() {
  const { data: s, error, reload } = useGet<Summary>("/summary"), content = useList("content").data, exps = useList("experiment").data;
  const job = useJob("briefing", reload);
  const last = useMemo(() => {
    const max = (xs: (string | null)[]) => xs.filter(Boolean).sort().at(-1) ?? null;
    return { post: max((content ?? []).map((c) => c.published_on)), learned: max((exps ?? []).filter((e) => e.outcome).map((e) => e.ends ?? e.updated_at.slice(0, 10))) };
  }, [content, exps]);
  if (error && !s) return <Problem retry={reload}>{error}</Problem>;
  if (!s) return <Bones n={3} h={180} />;

  const due = s.today_content.filter((c) => c.status !== "published"), done = s.today_content.length > 0 && !due.length;
  const next = due[0] ?? s.overdue[0] ?? s.upcoming[0];
  const lastNumber = Object.values(s.numbers).map((n) => n.now?.latest).filter((x): x is string => !!x).sort().at(-1);
  const c = s.campaign, starts = c?.starts && c.starts > s.today;
  return <>
    <Head title={full(s.today)} actions={<AIButton disabled={job.running} onClick={() => job.start("briefing", {})}>Review my week</AIButton>}>
      {c ? <>{starts ? `“${c.name}” starts ${midway(c.starts!)}.` : `“${c.name}”, day ${since(c.starts)! + 1} of ${daysBetween(c.starts!, c.ends!) + 1}.`} <Link to={`/campaigns/${c.id}`}>See the campaign</Link></> : "No campaign is running."}
    </Head>
    <div className="stack loose">
      <Working job={job} label="Looking at everything" />
      <div className="t-hero">
        <section className="t-now" style={{ background: "var(--lilac)", color: "#2A1C57" }} aria-label="Next to publish">
          {next ? <>
            <div className="row between"><b>{done ? "Done for today. Next up" : due.length ? "Today’s piece" : s.overdue.length ? "Still waiting" : "Nothing due today. Next up"}</b><span className="num">{relative(next.scheduled_for!)}</span></div>
            <blockquote>{next.hook || next.title}</blockquote>
            <p>{next.concept}</p>
            {next.beats.length > 0 && <ol className="t-beats">{next.beats.slice(0, 3).map((b, i) => <li key={i}><span>{b.label}</span><span className="t-say">{b.say || b.show}</span></li>)}</ol>}
            <footer><Link className="btn main-action" to={`/content/${next.id}`}>{next.status === "approved" ? "Open to publish" : "Open and finish"}<ArrowRight aria-hidden /></Link><StatusTag status={next.status} /><span className="chip">{PLATFORMS[next.platform]}</span>{due.length > 1 && <Link to="/calendar">{plural(due.length - 1, "more")} today</Link>}</footer>
          </> : <><blockquote>{done ? "Done for today." : "The calendar is empty."}</blockquote><p>Pick something from the bank, or let the calendar fill itself.</p><footer><Link className="btn main-action" to="/calendar">Plan the week<ArrowRight aria-hidden /></Link></footer></>}
        </section>
        <section className="t-counters" aria-label="Days since">
          <Counter pattern="Waves" n={since(last.post)} label={last.post ? "days since you last posted" : "Nothing posted yet"} />
          <Counter pattern="Mosaic" n={since(lastNumber)} label={lastNumber ? "days since fresh numbers" : "No numbers yet"} />
          <Counter pattern="Clouds" n={since(last.learned)} label={last.learned ? "days since an experiment ended" : "No experiment finished yet"} />
          <Counter pattern="Steps" n={since(RELEASED.on)} label={`days since ${RELEASED.version} went live`} />
        </section>
      </div>

      <section className="card"><div className="row between"><h2>Is it working?</h2><Link to="/numbers">All numbers</Link></div>
        <div className="t-nums" style={{ marginTop: 10 }}>{(["views", "page_views", "downloads", "installs", "active_users_30d", "shares"] as MetricKey[]).map((k) => { const { now, before } = s.numbers[k], diff = now && before && METRICS[k].sum ? now.value - before.value : null;
          return <div key={k}><span className="soft small">{METRICS[k].label}</span>{now ? <><span className="big num">{number(now.value)}</span><SourceTag source={now.source} /><span className="soft small">{now.covers > 1 ? `${now.covers} days to ${short(now.latest)}` : now.days === 1 ? `As of ${short(now.latest)}` : METRICS[k].sum ? "Last 28 days" : `Latest, ${short(now.latest)}`}{diff !== null && `, ${diff >= 0 ? "up" : "down"} ${number(Math.abs(diff))}`}</span></> : <><span className="big soft">–</span><Link className="small" to="/numbers">Add this number</Link></>}</div>; })}</div>
      </section>

      <div className="t-grid">
        <section className="card"><h2 style={{ marginBottom: 8 }}>Worth doing next</h2>
          {s.recommendations.length ? s.recommendations.slice(0, 5).map((r, i) => <details className="t-rec" key={r.id} open={i === 0}><summary><h3>{r.title}</h3></summary><div className="stack tight"><p className="soft">{r.why}</p>{r.action && <p><b>First step:</b> {r.action}</p>}
            {r.evidence.length > 0 && <div className="small soft"><p>Why we think so, with {r.confidence} confidence:</p><ul>{r.evidence.map((e, j) => <li key={j}>{e}</li>)}</ul></div>}
            <div className="row"><Button sm onClick={() => edit("recommendation", r.id, { status: "done" }).then(reload, say)}><Tick aria-hidden />Done</Button><Button sm kind="plain" onClick={() => edit("recommendation", r.id, { status: "dismissed" }).then(reload, say)}>Not for me</Button></div></div></details>)
            : <Empty title="All clear">Ask for a review and the advisor will look for what matters most.</Empty>}
        </section>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card"><div className="row between" style={{ marginBottom: 6 }}><h2>Coming up</h2><Link to="/calendar">Calendar</Link></div>
            {[...s.overdue, ...s.upcoming].length ? [...s.overdue, ...s.upcoming].slice(0, 6).map((x) => <Link className="t-item" key={x.id} to={`/content/${x.id}`}><time dateTime={x.scheduled_for!}>{relative(x.scheduled_for!)}</time><b className="grow clip">{x.title}</b><StatusTag status={x.status} /></Link>) : <p className="soft">Nothing in the next seven days.</p>}
            {s.needs_numbers > 0 && <p className="notice" style={{ marginTop: 10 }}>{plural(s.needs_numbers, "published piece")} {s.needs_numbers === 1 ? "has" : "have"} no numbers yet. Without them, nobody can say what works.</p>}
          </section>
          <section className="card"><div className="row between" style={{ marginBottom: 6 }}><h2>Experiments</h2><Link to="/experiments">All</Link></div>
            {s.running.map((e) => <Link className="t-item" key={e.id} to={`/experiments/${e.id}`}><b className="grow clip">{e.name}</b>{e.sample_needed ? <span className="soft num">{e.sample_so_far ?? 0} of {e.sample_needed}</span> : null}<StatusTag status="running" /></Link>)}
            {!s.running.length && <p className="soft">None running.{s.next_experiment && <> The strongest one waiting is <Link to={`/experiments/${s.next_experiment.id}`}>{s.next_experiment.name}</Link>.</>}</p>}
          </section>
          <section className="card"><h2 style={{ marginBottom: 6 }}>The pipeline</h2><div className="row between" style={{ marginTop: 10 }}>{["idea", "draft", "approved", "published"].map((k) => <Link key={k} to={`/content?status=${k}`} style={{ textDecoration: "none" }}><span className="big num">{s.counts[k] ?? 0}</span><br /><StatusTag status={k} /></Link>)}</div></section>
        </div>
      </div>
    </div>
  </>;
}
