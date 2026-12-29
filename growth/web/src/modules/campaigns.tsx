// Campaigns: one idea told many ways, for a set number of days. Each opens as a creative brief with its work laid out in time.
import { Copy, FlaskConical, PenLine, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { campaignStatus, PLATFORMS, type Rec } from "../../../shared/schema.ts";
import { add, drop, edit, say, useJob, useList } from "../api.ts";
import { addDays, daysBetween, month, plural, relative, short, today } from "../dates.ts";
import { go, Link, useRoute } from "../router.tsx";
import { AIButton, Bones, Button, Empty, Field, Head, Problem, Segmented, Select, Sheet, StatusTag, statusLabel, TextField, toast, Working } from "../ui.tsx";
import { copyOf, DateField, Gone, History, Lines, Prose, Refine, useDraft, useRefine } from "./strategy.tsx";
import "./campaigns.css";

type C = Rec<"campaign">; type P = Rec<"content">; type E = Rec<"experiment">;
const save = (id: string, d: Partial<C>) => edit("campaign", id, d).catch(say);
const STEPS = ["idea", "planned", "live", "done", "parked"] as const;
const WORK = [["published", "var(--green)"], ["approved", "var(--blue)"], ["draft", "var(--orange)"], ["idea", "var(--quiet)"]] as const;
const tone = (s: string) => WORK.find(([k]) => k === s)?.[1] ?? "var(--outline)";
const onDay = (p: P) => (p.status === "published" ? p.published_on ?? p.scheduled_for : p.scheduled_for);
const span = (c: C) => (c.starts && c.ends ? daysBetween(c.starts, c.ends) + 1 : null);
const low = (s: string) => s.replace(/^(Today|Tomorrow|Yesterday|In)\b/, (x) => x.toLowerCase());
/** Where it is right now, in words */
function moment(c: C) {
  const t = today(), n = span(c);
  if (c.status === "done" && !(c.ends && c.ends < t)) return "Finished";
  if (!c.starts) return c.status === "idea" ? "No dates yet" : "Needs a start date";
  if (c.starts > t) return `Starts ${low(relative(c.starts))}${n ? `, runs ${plural(n, "day")}` : ""}`;
  if (c.ends && c.ends < t) return `Ended ${low(relative(c.ends))}`;
  return n ? `Day ${daysBetween(c.starts, t) + 1} of ${n}` : `Day ${daysBetween(c.starts, t) + 1}, no end date`;
}
const Progress = ({ ps }: { ps: P[] }) => { const live = ps.filter((p) => p.status !== "parked"); return live.length ? <div className="cp-prog"><div className="cp-stack" aria-hidden>{WORK.map(([k, c]) => { const n = live.filter((p) => p.status === k).length; return n > 0 && <i key={k} style={{ flexGrow: n, background: c }} />; })}</div><p className="small">{WORK.flatMap(([k, c]) => { const n = live.filter((p) => p.status === k).length; return n ? [<span key={k}><i className="dot" style={{ background: c }} /><b className="num">{n}</b> {statusLabel(k).toLowerCase()}</span>] : []; })}</p></div> : null; };

/** The campaign's own days, with each piece where it falls. The list below holds the links, so this is a picture */
function Track({ c, ps, es }: { c: C; ps: P[]; es: E[] }) {
  if (!c.starts || !c.ends || c.ends < c.starts) return <p className="soft">Give it a start and an end to see the work laid out in time.</p>;
  const n = daysBetween(c.starts, c.ends) + 1, at = (d: string) => (daysBetween(c.starts!, d) / n) * 100, dated = ps.filter((p) => p.status !== "parked" && onDay(p)), inside = dated.filter((p) => onDay(p)! >= c.starts! && onDay(p)! <= c.ends!), by = Object.groupBy(inside, (p) => onDay(p)!);
  const every = n <= 21 ? 7 : n <= 45 ? 7 : n <= 100 ? 14 : 30, ticks = Array.from({ length: Math.ceil(n / every) }, (_, i) => addDays(c.starts!, i * every)), t = today(), tests = es.filter((e) => e.starts && e.starts <= c.ends! && (e.ends ?? c.ends!) >= c.starts!), none = ps.filter((p) => p.status !== "parked" && !onDay(p)).length, out = dated.length - inside.length;
  return <div className="stack tight"><div className="cp-track" role="img" aria-label={`${plural(inside.length, "piece")} dated between ${short(c.starts)} and ${short(c.ends)}, on ${plural(Object.keys(by).length, "day")}`}>
    <div className="cp-days" style={{ backgroundSize: `${100 / n}% 100%`, height: 44 + 19 * Math.max(1, ...Object.values(by).map((x) => x!.length)) }}>{Object.entries(by).map(([d, xs]) => <div key={d} className="cp-day" style={{ left: `${at(d)}%`, width: `${100 / n}%` }}>{xs!.map((p) => <i key={p.id} title={`${short(d)}: ${p.title}`} style={{ background: tone(p.status) }} />)}</div>)}{t >= c.starts && t <= c.ends && <div className="cp-today" style={{ left: `${at(t)}%` }}><span>Today</span></div>}</div>
    <div className="cp-ticks">{ticks.filter((d) => at(d) < 88).map((d) => <span key={d} style={{ left: `${at(d)}%` }}>{short(d)}</span>)}</div>
    {tests.map((e) => { const a = Math.max(0, at(e.starts!)), b = Math.min(100, at(addDays(e.ends ?? c.ends!, 1))); return <div key={e.id} className="cp-test"><i style={{ marginLeft: `${a}%`, width: `${Math.max(1, b - a)}%` }} /><span style={{ paddingLeft: `${Math.min(a, 60)}%` }}>{e.name}{e.ends && e.ends > c.ends! ? <span className="soft"> until {short(e.ends)}</span> : null}</span></div>; })}
  </div>{(none > 0 || out > 0) && <p className="small soft">{[none > 0 && `${plural(none, "piece")} without a date`, out > 0 && `${plural(out, "piece")} dated outside the campaign`].filter(Boolean).join(", ")}.</p>}</div>;
}

function Work({ c, ps, all }: { c: C; ps: P[]; all: P[] }) {
  const [adding, setAdding] = useState(false), [q, setQ] = useState(""), rows = [...ps].sort((a, b) => (onDay(a) ?? "9").localeCompare(onDay(b) ?? "9"));
  const put = (p: P, campaign_id: string | null, msg: string) => { const was = p.campaign_id; edit("content", p.id, { campaign_id }).then(() => toast(msg, { label: "Undo", do: () => void edit("content", p.id, { campaign_id: was }).catch(say) }), say); };
  const found = all.filter((p) => p.campaign_id !== c.id && p.status !== "parked" && `${p.title} ${p.hook} ${PLATFORMS[p.platform]}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <section className="stack"><div className="row between wrap"><h2>Content</h2><div className="row wrap"><Button sm aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? "Done adding" : <><Plus aria-hidden />Add from the bank</>}</Button><Link className="btn sm" to={`/content?campaign=${c.id}`}><PenLine aria-hidden />Write more</Link></div></div>
    <Progress ps={ps} />
    {adding && <div className="cp-add stack tight"><input className="input" type="search" autoFocus aria-label="Search the bank" placeholder="Search titles and hooks" value={q} onChange={(e) => setQ(e.target.value)} />{found.length ? <ul>{found.slice(0, 30).map((p) => <li key={p.id}><div className="grow"><b className="clip">{p.title}</b><span className="small soft">{PLATFORMS[p.platform]}{p.campaign_id ? ", in another campaign" : ""}</span></div><StatusTag status={p.status} /><Button sm aria-label={`Add ${p.title}`} onClick={() => put(p, c.id, `Added “${p.title}”`)}>Add</Button></li>)}</ul> : <p className="soft">{q ? "Nothing matches." : "Everything in the bank is already here."}</p>}{found.length > 30 && <p className="small soft">Showing 30 of {found.length}. Search to narrow it down.</p>}</div>}
    {rows.length ? <ul className="cp-rows">{rows.map((p) => <li key={p.id}><time className="small soft" dateTime={onDay(p) ?? undefined}>{onDay(p) ? short(onDay(p)!) : "No date"}</time><Link className="grow" to={`/content/${p.id}`}><b>{p.title}</b><span className="small soft">{PLATFORMS[p.platform]}</span></Link><StatusTag status={p.status} /><Button sm icon kind="plain" aria-label={`Take ${p.title} out of this campaign`} onClick={() => put(p, null, "Taken out. It’s still in the bank")}><X /></Button></li>)}</ul> : !adding && <p className="soft">Nothing here yet. Add pieces you already have, or write new ones for it.</p>}
  </section>;
}
function Tests({ c, es, all }: { c: C; es: E[]; all: E[] }) {
  const free = all.filter((e) => e.campaign_id !== c.id && e.status !== "done" && e.status !== "stopped"), put = (e: E, campaign_id: string | null) => edit("experiment", e.id, { campaign_id }).then(() => toast(campaign_id ? `Added “${e.name}”` : "Taken out. It’s still in Experiments", { label: "Undo", do: () => void edit("experiment", e.id, { campaign_id: e.campaign_id }).catch(say) }), say);
  return <section className="stack"><div className="row between wrap"><h2>Experiments</h2><Link className="btn sm" to={`/experiments?new=1&campaign=${c.id}&brief=${encodeURIComponent(`For the campaign “${c.name}”: ${c.objective}`)}`}><FlaskConical aria-hidden />Design one</Link></div>
    {es.length ? <ul className="cp-rows">{es.map((e) => <li key={e.id}><Link className="grow" to={`/experiments/${e.id}`}><b>{e.name}</b><span className="small soft">{e.sample_needed ? `${e.sample_so_far ?? 0} of ${e.sample_needed} counted` : "No sample size"}</span></Link><StatusTag status={e.status} /><Button sm icon kind="plain" aria-label={`Take ${e.name} out of this campaign`} onClick={() => put(e, null)}><X /></Button></li>)}</ul> : <p className="soft">None yet. Without one, you’ll have an opinion at the end, not an answer.</p>}
    {free.length > 0 && <Select hideLabel label="Add an experiment you have" value="" options={[["", "Add one you already have"], ...free.map((e) => [e.id, e.name] as const)]} onChange={(v) => { const e = free.find((x) => x.id === v); if (e) void put(e, c.id); }} />}
  </section>;
}

function Brief({ c: stored, onClose }: { c: C; onClose: () => void }) {
  const c = { ...stored, status: campaignStatus(stored, today()) };
  const content = useList("content"), exps = useList("experiment"), r = useRefine("campaign", stored), set = (d: Partial<C>) => save(c.id, d), t = today();
  const ps = (content.data ?? []).filter((p) => p.campaign_id === c.id), es = (exps.data ?? []).filter((e) => e.campaign_id === c.id);
  // The dates decide what's on, so choosing a status moves the dates that would argue with it
  const move = (status: C["status"]) => {
    const was = { status: stored.status, starts: c.starts, ends: c.ends }, over = !!c.ends && c.ends < t, d: Partial<C> = { status };
    if (status === "live" || status === "planned") { if (over) d.ends = null; if (status === "live" ? !c.starts || c.starts > t : !!c.starts && c.starts <= t) d.starts = status === "live" ? t : null; }
    const also = [d.starts ? "starting today" : d.starts === null && "without a start date", d.ends === null && "with no end date"].filter(Boolean).join(" and ");
    void set(d).then(() => toast(statusLabel(status) + (also && `, ${also}`), { label: "Undo", do: () => void set(was) }));
  };
  const copy = async () => { try { const n = await add("campaign", { ...copyOf(stored), name: `${c.name}, copy`, status: "idea", starts: null, ends: null, origin: "you" }); go(`/campaigns/${n.id}`); toast("Copied. The pieces stay with the original"); } catch (e) { say(e); } };
  // Plans mention experiments by id; people know them by name
  const names = (s: string) => (exps.data ?? []).reduce((x, e) => x.replaceAll(e.id, `“${e.name}”`), s);
  const nudge = c.starts && c.ends && c.ends < c.starts ? "It ends before it starts." : c.status === "planned" && !c.starts ? "It’s planned, but has no start date." : null;
  const text = (label: string, k: "objective" | "audience" | "insight" | "visual" | "distribution", ph: string) => <TextField multiline keep={`campaign/${c.id}/${k}`} label={label} value={c[k]} placeholder={ph} onSave={(v) => set({ [k]: v })} />;
  return <Sheet wide title="Campaign brief" onClose={onClose} foot={<><Button sm kind="plain" onClick={copy}><Copy aria-hidden />Duplicate</Button><Button sm kind="plain" className="danger" onClick={() => { onClose(); void drop("campaign", c.id, `Deleted “${c.name}”`); }}><Trash2 aria-hidden />Delete</Button><span className="grow" /><span className="soft small st-saved">Changes save by themselves</span></>}>
    <div className="cp-sheet">
      <header inert={r.job.running}><div className="cp-name"><TextField multiline keep={`campaign/${c.id}/name`} label="Name" value={c.name} onSave={(v) => (v.trim() ? set({ name: v.trim() }) : toast("It needs a name, so the old one stays."))} /></div>
        <div className="cp-bar"><Segmented label="Status" value={c.status} options={STEPS.map((s) => [s, statusLabel(s)] as const)} onChange={move} /><div className="cp-dates"><DateField label="Starts" value={c.starts} onSave={(starts) => set({ starts })} /><DateField label="Ends" value={c.ends} onSave={(ends) => set({ ends })} /></div><span className="soft">{moment(c)}</span></div>
        {nudge && <p className="notice warn cp-nudge"><span>{nudge}</span></p>}</header>
      {content.error && !content.data ? <Problem retry={content.reload}>{content.error}</Problem> : <section aria-label="The work in time"><Track c={c} ps={ps} es={es} /></section>}
      <div className="cp-grid"><div className="stack loose">
        <Refine r={r} placeholder="Ask for a change, like “make it work with two videos a week”" />
        <div className="cp-brief" inert={r.job.running}>
          <div className="cp-big"><TextField multiline keep={`campaign/${c.id}/concept`} label="The idea" value={c.concept} onSave={(concept) => set({ concept })} placeholder="One idea, simple enough to say out loud" /></div>
          {text("Insight", "insight", "Something true about people, not about the app")}
          {text("Objective", "objective", "What should be different when it’s over")}
          {text("Audience", "audience", "Who it’s for, and who it isn’t")}
          <Lines keep={`campaign/${c.id}/messaging`} label="Things to say" items={c.messaging} addLabel="Add a line" onSave={(messaging) => set({ messaging })} />
          {text("How it looks", "visual", "What you’d recognise with the sound off")}
          <Lines keep={`campaign/${c.id}/formats`} label="Formats" items={c.formats} addLabel="Add a format" onSave={(formats) => set({ formats })} />
          {text("Where it goes", "distribution", "Which channels, how often, and what you’ll do after posting")}
          <Lines keep={`campaign/${c.id}/success_metrics`} label="How we’ll know it worked" items={c.success_metrics} addLabel="Add a measure" onSave={(success_metrics) => set({ success_metrics })} />
          <Prose keep={`campaign/${c.id}/experiment_plan`} label="What we’re testing" value={c.experiment_plan} show={names} onSave={(experiment_plan) => set({ experiment_plan })} placeholder="What this campaign could teach us" />
          <Prose keep={`campaign/${c.id}/notes`} label="Notes" value={c.notes} show={names} onSave={(notes) => set({ notes })} placeholder="Anything to remember" />
        </div></div>
        <aside className="stack loose">{content.data ? <Work c={c} ps={ps} all={content.data} /> : <Bones n={2} />}{exps.data ? <Tests c={c} es={es} all={exps.data} /> : <Bones n={1} />}<History type="campaign" rec={c} /></aside></div>
    </div>
  </Sheet>;
}

function New({ job, onClose }: { job: ReturnType<typeof useJob>; onClose: () => void }) {
  const [brief, setBrief] = useDraft("campaign"), [starts, setStarts] = useState(""), [days, setDays] = useState("14"), n = Number(days), ok = Number.isInteger(n) && n >= 1 && n <= 120;
  const mine = async () => { try { const c = await add("campaign", { name: "New campaign", concept: brief, starts: starts || null, ends: starts && ok ? addDays(starts, n - 1) : null, origin: "you" }); setBrief(""); go(`/campaigns/${c.id}`, true); } catch (e) { say(e); } };
  return <Sheet title="New campaign" onClose={onClose} foot={<><AIButton kind="main" disabled={job.running || !ok} onClick={() => { void job.start("campaign", { brief, starts: starts || null, days: n }); go("/campaigns"); }}>Plan it with AI</AIButton><Button disabled={!ok} onClick={mine}>Write it myself</Button></>}>
    <div className="stack loose"><Field label="What’s it about?" hint="Optional. With nothing here, the AI picks the strongest opportunity it can see."><textarea className="input" rows={5} value={brief} placeholder="Something for the week the clocks change. Quiet, funny, about lost hours." onChange={(e) => setBrief(e.target.value)} /></Field>
      <div className="cp-dates"><Field label="Starts" hint="Optional"><input className="input" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} /></Field><Field label="How many days?" bad={!ok} hint={ok ? (starts ? `Ends ${short(addDays(starts, n - 1))}` : "1 to 120") : "Between 1 and 120"}><input className="input" type="number" min={1} max={120} value={days} onChange={(e) => setDays(e.target.value)} /></Field></div>
      <p className="soft">It’s saved as an idea. Nothing goes in the calendar until you put it there.</p></div></Sheet>;
}

/** Every dated campaign on one line of months */
function Year({ cs }: { cs: C[] }) {
  const dated = cs.filter((c) => c.starts && c.status !== "parked").sort((a, b) => a.starts!.localeCompare(b.starts!));
  if (!dated.length) return null;
  const from = [today(), ...dated.map((c) => c.starts!)].sort()[0]!.slice(0, 8) + "01", far = dated.map((c) => c.ends ?? c.starts!).sort().at(-1)!, months: string[] = [];
  for (let d = from; d <= far || months.length < 4; d = addDays(d, 32).slice(0, 8) + "01") months.push(d);
  const end = addDays(months.at(-1)!, 32).slice(0, 8) + "01", w = daysBetween(from, end), at = (d: string) => (daysBetween(from, d) / w) * 100;
  return <section className="cp-year" aria-labelledby="cp-y"><h2 id="cp-y">The months ahead</h2><div className="cp-plot"><div className="cp-months">{months.map((m) => <span key={m} style={{ left: `${at(m)}%` }}>{month(m).split(" ")[0]!.slice(0, 3)}</span>)}</div>
    <div className="cp-now" style={{ left: `${at(today())}%` }}><span>Today</span></div>
    {dated.map((c) => { const a = at(c.starts!), b = at(addDays(c.ends ?? c.starts!, 1)); return <Link key={c.id} to={`/campaigns/${c.id}`} className={c.status}><i style={{ marginLeft: `${a}%`, width: `${b - a}%` }} /><span style={a > 50 ? { textAlign: "right", paddingRight: `${Math.max(0, 100 - b)}%` } : { paddingLeft: `${a}%` }}><em><b>{c.name}</b> <span className="soft">{short(c.starts!)}{c.ends && ` to ${short(c.ends)}`}</span></em></span></Link>; })}
</div></section>;
}
const Group = ({ title, cs, content, children }: { title: string; cs: C[]; content: P[]; children?: ReactNode }) => cs.length ? <section><h2>{title}</h2>{children}<ul className="cp-list">{cs.map((c) => { const n = content.filter((p) => p.campaign_id === c.id && p.status !== "parked").length; return <li key={c.id}><div><h3><Link className="st-link" to={`/campaigns/${c.id}`}>{c.name}</Link></h3><span className="small soft">{moment(c)}{n > 0 && `, ${plural(n, "piece")}`}{c.origin === "ai" && ", written by AI"}</span></div><p>{c.insight || c.concept || <span className="soft">Not written yet</span>}</p></li>; })}</ul></section> : null;

export default function Campaigns() {
  const { data: all, error, reload } = useList("campaign"), content = useList("content").data ?? [], { parts, query } = useRoute(), id = parts[1], [, setBrief] = useDraft("campaign");
  const job = useJob("campaign", (o) => { setBrief(""); const to = `/campaigns/${o.ids[0]}`; if (location.pathname === "/campaigns" && !location.search) go(to); else toast("Your new campaign is ready", { label: "Open", do: () => go(to) }); });
  const data = useMemo(() => all?.map((c) => ({ ...c, status: campaignStatus(c, today()) })), [all]);
  const lead = useMemo(() => { const xs = data ?? []; return xs.filter((c) => c.status === "live").sort((a, b) => (a.ends ?? "9").localeCompare(b.ends ?? "9"))[0] ?? xs.filter((c) => c.status === "planned" && c.starts).sort((a, b) => a.starts!.localeCompare(b.starts!))[0]; }, [data]);
  if (error && !data) return <Problem retry={reload}>{error}</Problem>;
  if (!data) return <Bones n={3} h={180} />;
  const rest = data.filter((c) => c.id !== lead?.id), rec = all!.find((c) => c.id === id), of = (...s: C["status"][]) => rest.filter((c) => s.includes(c.status)).sort((a, b) => (a.starts ?? "9").localeCompare(b.starts ?? "9")), ps = content.filter((p) => p.campaign_id === lead?.id);
  return <div className="cp">
    <Head title="Campaigns" actions={<Button kind="main" onClick={() => go("/campaigns?new=1")}><Plus aria-hidden />New campaign</Button>}>One idea, told many ways, for a set number of days.</Head>
    <div className="stack cp-page"><Working job={job} label="Planning" />
      {!data.length && <Empty title="No campaigns yet" action={<Button kind="main" onClick={() => go("/campaigns?new=1")}>Plan the first one</Button>}>Pick one thing worth saying for two weeks. It’s easier than thinking of something new every day.</Empty>}
      {lead && <section className="cp-lead"><div className="row between"><b>{lead.status === "live" ? "Live now" : "Up next"}</b><span className="num">{moment(lead)}</span></div><h2><Link to={`/campaigns/${lead.id}`}>{lead.name}</Link></h2><p>{(lead.concept || lead.objective).split(/(?<=[.?!])\s/).slice(0, 2).join(" ")}</p><footer><Link className="btn main-action" to={`/campaigns/${lead.id}`}>Open the brief</Link><span>{ps.length ? `${ps.filter((p) => p.status === "published").length} of ${plural(ps.filter((p) => p.status !== "parked").length, "piece")} published` : "No pieces linked yet"}</span></footer></section>}
      <Year cs={data} />
      <Group title={lead?.status === "live" ? "Also live or planned" : "Also planned"} cs={of("live", "planned")} content={content} /><Group title="Ideas" cs={of("idea")} content={content} /><Group title="Done" cs={of("done")} content={content} /><Group title="Parked" cs={of("parked")} content={content} />
    </div>
    {query.has("new") && <New job={job} onClose={() => go("/campaigns")} />}
    {id && (rec ? <Brief key={id} c={rec} onClose={() => go("/campaigns")} /> : <Gone what="campaign" onClose={() => go("/campaigns")} />)}
  </div>;
}
