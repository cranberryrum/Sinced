// The Monday routine, seen from the page. The server decides whether it's due; this asks, waits and reports.
import { useEffect } from "react";
import { api, refresh, refreshAll, say, useGet } from "./api.ts";
import { plural } from "./dates.ts";
import { Button, Eyes } from "./ui.tsx";

export type WeeklyView = { on: boolean; state: "quiet" | "running" | "done" | "failed"; phase: "fetching" | "reviewing" | null; fetched: { label: string; rows: number }[]; missed: { label: string; error: string }[]; job: string | null; suggestions: number; error: string | null };
const start = (again = false) => api("/weekly", "POST", { again }).then(() => refresh("/weekly"));

/** Lives in the frame, so it works whichever page is opened first */
export function useWeekly() {
  const { data } = useGet<WeeklyView>("/weekly"), running = data?.state === "running";
  useEffect(() => {
    // Quietly: if the workspace can't be reached, the page itself says so
    const ask = () => { if (document.visibilityState === "visible") void start().catch(() => {}); };
    ask(); document.addEventListener("visibilitychange", ask);
    return () => document.removeEventListener("visibilitychange", ask);
  }, []);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void refresh("/weekly"), 1500);
    return () => { clearInterval(t); refreshAll(); };
  }, [running]);
}
const names = (xs: string[]) => new Intl.ListFormat("en-GB").format(xs);

export function Weekly({ waiting }: { /** Posts whose numbers are still to be typed in */ waiting: number }) {
  const { data: w } = useGet<WeeklyView>("/weekly");
  if (!w || w.state === "quiet") return null;
  const away = () => void api("/weekly", "PATCH", { seen: true }).then(() => refresh("/weekly"), say), again = () => start(true).catch(say);
  if (w.state === "running") return <div className="card working" role="status"><Eyes /><div className="grow"><b>{w.phase === "fetching" ? "Fetching your numbers" : "Reviewing your week"}</b><div className="soft small">It’s a new week, so this started by itself. You can leave this page.</div></div>
    {w.job && <Button sm kind="plain" onClick={() => api(`/jobs/${w.job}`, "DELETE").then(() => refresh("/weekly"), say)}>Stop</Button>}</div>;
  const got = w.fetched.length > 0 && `Fetched: ${names(w.fetched.map((f) => f.label.replace(/^A(?!pp Store)/, "a").replace(/^D/, "d")))}.`;
  const bad = w.state === "failed" || w.missed.length > 0;
  return <div className="card row wrap" role="status"><div className="grow stack tight" style={{ flexBasis: 260 }}><b>{w.state === "done" ? `Your weekly review is ready, with ${plural(w.suggestions, "suggestion")}` : w.error === "Stopped." ? "You stopped the weekly review" : "The weekly review didn’t finish"}</b>
    {got && <span>{got}</span>}{w.missed.map((m) => <span key={m.label}>{m.label} didn’t arrive. {m.error}</span>)}{w.state === "failed" && w.error !== "Stopped." && <span>{w.error}</span>}
    {w.state === "done" && waiting > 0 && <span>It couldn’t see {plural(waiting, "post")} without a week-old number. Add those, then press Review my week for a fuller answer.</span>}</div>
    {bad && <Button sm onClick={again}>Try again</Button>}<Button sm kind="plain" onClick={away}>{bad ? "Hide this" : "Got it"}</Button></div>;
}
