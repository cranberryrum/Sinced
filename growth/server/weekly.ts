// The Monday routine: the first time the workspace is opened in a new week, it fetches the
// connected numbers, then asks the advisor to review the week. Once a week, and it can be turned off.
import { config } from "./config.ts";
import * as store from "./db.ts";
import { aiStatus } from "./ai/provider.ts";
import * as jobs from "./ai/jobs.ts";
import { monday, today } from "./numbers.ts";
import { SourceError } from "./sources/http.ts";
import * as apple from "./sources/appstore.ts";
import { syncPosthog } from "./sources/posthog.ts";

export const syncs: Record<string, { label: string; ready: () => boolean; run: () => Promise<{ rows: number }> }> = {
  posthog: { label: "App numbers", ready: () => !!config.posthog.key, run: () => syncPosthog() },
  sales: { label: "Downloads", ready: () => apple.ascStatus().key && apple.ascStatus().vendor, run: () => apple.syncSales() },
  reviews: { label: "App Store reviews", ready: () => apple.ascStatus().key, run: () => apple.syncReviews() },
};
export async function sync(name: string) {
  const r = await syncs[name]!.run();
  store.kv.set(`sync_${name}`, new Date().toISOString()); store.note(`Synced ${name}`, `${r.rows} rows`);
  return r;
}

type Run = { week: string; phase: "fetching" | "reviewing"; fetched: { label: string; rows: number }[]; missed: { label: string; error: string }[]; job: string | null; error: string | null; seen: boolean };
let going = false;
const read = (): Run | null => { const v = store.kv.get("weekly"); return v ? JSON.parse(v) : null; };
const write = (r: Run) => store.kv.set("weekly", JSON.stringify(r));
export const isOn = () => store.kv.get("weekly_off") !== "yes";
export const turn = (on: boolean) => store.kv.set("weekly_off", on ? "" : "yes");
export const seen = () => { const r = read(); if (r) write({ ...r, seen: true }); };

export function view() {
  const r = read();
  if (!r || r.seen) return { on: isOn(), state: "quiet" as const, phase: null, fetched: [], missed: [], job: null, suggestions: 0, error: null };
  const j = r.job ? jobs.job(r.job) : null, cut = r.phase === "fetching" && !going;
  const state = r.phase === "fetching" && !cut ? "running" : j?.state === "running" ? "running" : j?.state === "done" ? "done" : "failed";
  return { on: isOn(), state, phase: r.phase, fetched: r.fetched, missed: r.missed, job: r.job, suggestions: (j?.output as { ids?: string[] } | null)?.ids?.length ?? 0,
    error: state === "failed" ? cut ? "The workspace was closed before this finished." : r.error ?? j?.error ?? "The review didn’t finish." : null } as const;
}

/** Called whenever the workspace is opened. Starts nothing unless a new week has begun, or it was asked to */
export function opened(force = false, on = today()) {
  const week = monday(on), last = read();
  if (going || view().state === "running") return view();
  if (!force) {
    if (!isOn() || (last && last.week >= week)) return view();
    // Brand new, in the middle of a week: there's no week to look back on yet
    if (!last && on !== week) { write({ week, phase: "reviewing", fetched: [], missed: [], job: null, error: null, seen: true }); return view(); }
  }
  const r: Run = { week, phase: "fetching", fetched: [], missed: [], job: null, error: null, seen: false };
  going = true; write(r);
  void run(r).catch((e) => { console.error(e); write({ ...r, phase: "reviewing", error: "Something broke. The server log has the details." }); }).finally(() => { going = false; });
  return view();
}
async function run(r: Run) {
  for (const [name, s] of Object.entries(syncs)) if (s.ready()) {
    // One source failing mustn't cost the others, or the review
    try { r.fetched.push({ label: s.label, rows: (await sync(name)).rows }); }
    catch (e) { if (!(e instanceof SourceError)) console.error(e); r.missed.push({ label: s.label, error: e instanceof SourceError ? e.message : "Something broke. The server log has the details." }); }
    write(r);
  }
  r.phase = "reviewing";
  if (!aiStatus().ready) r.error = `The review needs AI, which isn’t set up. ${aiStatus().how}.`;
  else try { r.job = jobs.start("briefing", {}); } catch (e) { r.error = (e as Error).message; }
  write(r);
}
