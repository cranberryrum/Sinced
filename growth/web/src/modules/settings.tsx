// Connections: what's plugged in, what isn't, and exactly how to plug it in.
// Keys live in growth/.env on this machine, never in the browser, so this page
// can check them but not take them.
import { Download, RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, refresh, refreshAll, say, useGet } from "../api.ts";
import { number, plural } from "../dates.ts";
import { Bones, Button, Head, Problem, Segmented, TextField, toast } from "../ui.tsx";
import type { WeeklyView } from "../weekly.tsx";
import "./settings.css";

type Status = {
  ai: { ready: boolean; provider: string | null; how: string; model: string }; images: { ready: boolean; how: string };
  posthog: { ready: boolean; project: string; last: string | null }; app_store: { key: boolean; vendor: boolean; last_sales: string | null; last_reviews: string | null };
  password: boolean; usage: { task: string; runs: number; failed: number; cost: number | null; seconds: number | null }[];
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null);
const State = ({ ok, children }: { ok: boolean; children: ReactNode }) => <span className="s-state"><i className="dot" style={{ background: ok ? "var(--green)" : "var(--outline)" }} />{children}</span>;

function Connection({ name, does, ok, state, setup, children }: { name: string; does: string; ok: boolean; state: string; setup: ReactNode; children?: ReactNode }) {
  return <section className="card stack">
    <div className="row between wrap top"><div className="grow" style={{ flexBasis: 260 }}><h2>{name}</h2><p className="soft" style={{ marginTop: 4 }}>{does}</p></div><State ok={ok}>{state}</State></div>
    {children}{ok ? <details><summary>How it’s set up</summary>{setup}</details> : setup}
  </section>;
}
function Sync({ source, label, last }: { source: string; label: string; last: string | null }) {
  const [busy, set] = useState(false), [bad, setBad] = useState<string>();
  const run = async () => {
    set(true); setBad(undefined);
    try { const r = await api<{ rows: number }>(`/sync/${source}`, "POST"); toast(r.rows ? `${plural(r.rows, "row")} fetched` : "Nothing new"); refreshAll(); }
    catch (e) { setBad((e as Error).message); } finally { set(false); }
  };
  return <div className="stack tight"><div className="row wrap"><Button sm disabled={busy} onClick={run}><RefreshCw aria-hidden />{busy ? "Fetching" : label}</Button><span className="soft small">{when(last) ? `Last fetched ${when(last)}` : "Never fetched"}</span></div>{bad && <Problem retry={run}>{bad}</Problem>}</div>;
}
const Env = () => <li><span>Open <code>growth/.env</code>. If it isn’t there, copy <code>growth/.env.example</code> and call it <code>.env</code>.</span></li>;
const Restart = () => <li><span>Stop the workspace, start it again with <code>npm start</code>, then come back here.</span></li>;

export default function Settings() {
  const { data: s, error, reload } = useGet<Status>("/status"), note = useGet<{ text: string }>("/note"), weekly = useGet<WeeklyView>("/weekly").data;
  if (error && !s) return <Problem retry={reload}>{error}</Problem>;
  if (!s) return <Bones n={4} h={150} />;
  const asc = s.app_store.key, runs = s.usage.reduce((a, u) => a + u.runs, 0), cost = s.usage.reduce((a, u) => a + (u.cost ?? 0), 0);
  return <>
    <Head title="Connections" actions={<Button sm onClick={reload}><RefreshCw aria-hidden />Check again</Button>}>Everything works without these except the live numbers. Keys stay in a file on this machine. This page can’t see or store them.</Head>
    <div className="s-list">
      <Connection name="AI" does="Writes content, campaigns, experiments and listings, and answers in the advisor." ok={s.ai.ready} state={s.ai.ready ? "Ready" : "Not set up"}
        setup={<ol className="s-steps"><li><span>On your own Mac, install Claude Code and sign in. The workspace uses that login, so there’s no key to make.</span></li><li><span>Running it on a server instead? Put <code>ANTHROPIC_API_KEY</code> in <code>growth/.env</code>. That’s billed per use.</span></li></ol>}>
        {s.ai.ready && <p>{s.ai.how}. Model: {s.ai.model}.{runs > 0 && ` Asked ${plural(runs, "time")}${s.ai.provider === "cli" && cost ? `, worth about $${cost.toFixed(2)} at API prices` : ""}.`}</p>}
      </Connection>
      <Connection name="PostHog" does="Installs, active people, counters made, milestones and shares, from inside the app." ok={s.posthog.ready} state={s.posthog.ready ? "Key added" : "Not connected"}
        setup={<ol className="s-steps"><li><span>In PostHog, open Settings, then Personal API keys. Make one with the scope “Query: read” and nothing else.</span></li><Env /><li><span>Set <code>POSTHOG_PERSONAL_API_KEY</code>. The project is already {s.posthog.project}.</span></li><Restart /></ol>}>
        {s.posthog.ready && <Sync source="posthog" label="Fetch app numbers" last={s.posthog.last} />}
      </Connection>
      <Connection name="App Store Connect" does="Downloads by day, and reviews. Views and page views aren’t in this connection: import those from a file on the Numbers page." ok={asc} state={asc ? (s.app_store.vendor ? "Key added" : "Vendor number missing") : "Not connected"}
        setup={<ol className="s-steps"><li><span>In App Store Connect, open Users and Access, then Integrations. Make a team key with the role Sales and Reports. Add Customer Support if you want reviews.</span></li><li><span>Download the <code>.p8</code> file. Apple only lets you do that once. Keep it outside this folder.</span></li><Env /><li><span>Set <code>ASC_ISSUER_ID</code>, <code>ASC_KEY_ID</code>, <code>ASC_PRIVATE_KEY_PATH</code>, and <code>ASC_VENDOR_NUMBER</code> from Payments and Financial Reports.</span></li><Restart /></ol>}>
        {asc && <>{s.app_store.vendor && <Sync source="sales" label="Fetch downloads" last={s.app_store.last_sales} />}<Sync source="reviews" label="Fetch reviews" last={s.app_store.last_reviews} /></>}
      </Connection>
      <Connection name="Picture generation" does="Makes photos and backdrops for posts. Counter cards don’t need it." ok={s.images.ready} state={s.images.ready ? "Key added" : "Not connected"}
        setup={<ol className="s-steps"><Env /><li><span>Set <code>OPENAI_API_KEY</code> or <code>GEMINI_API_KEY</code>. Both are billed per picture.</span></li><Restart /><li><span>Without a key, copy the prompt from Pictures, make the picture anywhere you like, and upload it.</span></li></ol>} />
      <Connection name="Instagram and TikTok" does="Posting and post numbers." ok={false} state="By hand"
        setup={<p className="soft">Not connected, on purpose. Both need an approved developer app and a business account, which is a lot of work for three posts a week. Post from your phone, paste the link on the piece, and type in its numbers a week later.</p>} />
      {weekly && <section className="card row between wrap">
        <div className="grow" style={{ flexBasis: 260 }}><h2>Monday routine</h2><p className="soft" style={{ marginTop: 4 }}>The first time you open the workspace each week, it fetches numbers from whatever is connected, then has the AI review your week. It uses one AI request. Nothing runs while the workspace is closed.</p></div>
        <Segmented label="Monday routine" value={weekly.on ? "on" : "off"} options={[["on", "On"], ["off", "Off"]]} onChange={(v) => void api("/weekly", "PATCH", { on: v === "on" }).then(() => refresh("/weekly"), say)} />
      </section>}
      <section className="card stack">
        <div><h2>What the AI should know</h2><p className="soft" style={{ marginTop: 4 }}>Anything not written elsewhere: how much time you have, what you won’t do, what changed this week. It’s read before every answer.</p></div>
        {note.data ? <TextField label="Your note" multiline value={note.data.text} placeholder="I can film on weekends only" onSave={(text) => api("/note", "PUT", { text }).then(() => { note.reload(); toast("Saved"); }, (e) => toast(e.message))} /> : <Bones n={1} h={64} />}
      </section>
      <section className="card row between wrap">
        <div className="grow" style={{ flexBasis: 260 }}><h2>Your data</h2><p className="soft" style={{ marginTop: 4 }}>Kept in one file, <code className="s-env">growth/data/growth.db</code>. It isn’t uploaded anywhere or added to git.{s.password ? " This copy asks for a password." : " This copy only answers this machine."}</p></div>
        <a className="btn" href="/api/export" download><Download aria-hidden />Download everything</a>
      </section>
      {runs > 0 && <section className="card"><h2 style={{ marginBottom: 8 }}>AI use</h2><div className="scroll-x"><table className="table num"><thead><tr><th>Task</th><th>Runs</th><th>Failed</th><th>Usual wait</th></tr></thead><tbody>{s.usage.map((u) => <tr key={u.task}><td>{u.task.replace("_", " ")}</td><td>{u.runs}</td><td>{u.failed ?? 0}</td><td>{u.seconds ? `${number(Math.round(u.seconds))} seconds` : "–"}</td></tr>)}</tbody></table></div></section>}
    </div>
  </>;
}
