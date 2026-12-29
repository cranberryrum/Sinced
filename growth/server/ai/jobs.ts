// AI work takes seconds to minutes, so it runs as a job the interface can poll.
// Finished jobs stay in the database: a reload or a closed tab loses nothing.
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { redact } from "../config.ts";
import { change, create, db, get, note, transaction } from "../db.ts";
import { AIError, ask } from "./provider.ts";
import { outputFor, page, TASKS, tidy, type TaskName } from "./tasks.ts";
import { system } from "./context.ts";

const RESTARTED = "The app was restarted while this was running. Try again.";
let closing = false;
const live = new Map<string, AbortController>();
/** Jobs cut off by a crash. Called once the port is ours: a second copy that can't start must not touch the first one's work */
export const recover = () => void db.prepare("UPDATE jobs SET state = 'failed', error = ?, ended_at = ? WHERE state = 'running'").run(RESTARTED, new Date().toISOString());

export function start(name: TaskName, raw: unknown): string {
  const input = TASKS[name].input.parse(raw) as any, id = randomUUID(), stop = new AbortController();
  if (live.size >= 4) throw new AIError("Four things are already being written. Wait for one to finish.");
  if (name === "refine" && !get(input.type, input.id)) throw new AIError("That item is gone.");
  // The prompt is built now, so what the advisor sees is the moment you asked. Before the row is written, so a failure here leaves no job running forever
  const before = name === "refine" ? get(input.type, input.id) : null;
  const t = TASKS[name], prompt = (t.prompt as (i: any) => string)(input);
  db.prepare("INSERT INTO jobs (id, task, state, input, started_at) VALUES (?, ?, 'running', ?, ?)").run(id, name, JSON.stringify(input), new Date().toISOString());
  live.set(id, stop);
  if (name === "advisor") create("message", { role: "you", body: input.question });
  void ask<any>({ system: system(t.role), prompt, schema: outputFor(name, input), signal: stop.signal })
    .then((a) => { if (stop.signal.aborted) throw new AIError("Stopped."); return a; })
    .then((a) => end(id, "done", { output: JSON.stringify(transaction(() => save(name, input, a.data, before))), provider: a.provider, model: a.model, cost: a.cost }))
    .catch((e) => {
      const known = e instanceof AIError ? e.message : e instanceof ZodError ? "The answer came back with a part missing or too long, so nothing was saved. Try again." : null;
      if (!known) console.error(redact(e?.stack ?? String(e)));
      end(id, "failed", { error: closing ? RESTARTED : known ?? "Something went wrong while writing. The server log has the details." });
    })
    .finally(() => live.delete(id));
  return id;
}
function end(id: string, state: string, o: { output?: string; error?: string; provider?: string; model?: string; cost?: number | null }) {
  db.prepare("UPDATE jobs SET state = ?, output = ?, error = ?, provider = ?, model = ?, cost = ?, ended_at = ? WHERE id = ?").run(state, o.output ?? null, o.error ?? null, o.provider ?? null, o.model ?? null, o.cost ?? null, new Date().toISOString(), id);
}
/** Answers are saved straight away as drafts, so nothing good is lost by closing a tab */
function save(name: TaskName, input: any, out: any, before: any): unknown {
  switch (name) {
    case "content": {
      if (!out.pieces.length) throw new AIError("Claude sent nothing back. Try again.");
      const made = out.pieces.slice(0, input.count).map((p: any) => create("content", { ...p, platform: input.platform, territory: input.territory ?? p.territory, campaign_id: input.campaign_id, status: "draft", origin: "ai" }));
      note(`Wrote ${made.length} draft${made.length === 1 ? "" : "s"}`, made.map((m: any) => m.title).join(", "));
      return { type: "content", ids: made.map((m: any) => m.id) };
    }
    case "campaign": {
      const starts = input.starts, ends = starts ? new Date(Date.parse(starts + "T12:00:00Z") + (input.days - 1) * 864e5).toISOString().slice(0, 10) : null;
      const r = create("campaign", { ...out, starts, ends, status: "idea", origin: "ai" }); note("Planned a campaign", r.name); return { type: "campaign", ids: [r.id] };
    }
    case "experiment": { const r = create("experiment", { ...tidy("experiment", out), origin: "ai" }); note("Designed an experiment", r.name); return { type: "experiment", ids: [r.id] }; }
    case "strategy": { const r = create("strategy", { ...out, kind: input.kind, evidence: "hypothesis", order: 999, origin: "ai" }); note("Added to strategy", r.title); return { type: "strategy", ids: [r.id] }; }
    case "listing": { const r = create("listing", { ...out, origin: "ai" }); note("Wrote an App Store listing", r.name); return { type: "listing", ids: [r.id] }; }
    case "refine": {
      const next = tidy(input.type, out.record), now = get(input.type, input.id) as any;
      // Leave alone what the owner changed while it was writing, and the rules of an experiment that has started
      for (const k of Object.keys(next)) if (now && JSON.stringify(now[k]) !== JSON.stringify(before?.[k])) delete next[k];
      if (input.type === "experiment" && now?.status !== "backlog") for (const k of ["metric", "decision_rule", "sample_needed"]) delete next[k];
      const did = change(input.type, input.id, next, input.instruction.slice(0, 200)), r = did?.rec;
      if (!r) throw new AIError("That item was deleted while it was being rewritten.");
      if (did.rev !== null) note("Rewrote", "title" in r ? r.title : (r as any).name);
      return { type: input.type, ids: [input.id], changed: out.changed, rev: did.rev, fields: did.fields };
    }
    case "advisor": { const m = create("message", { role: "advisor", body: out.answer, evidence: out.evidence, unknowns: out.unknowns, actions: out.actions.slice(0, 3), confidence: out.confidence }); return { type: "message", ids: [m.id] }; }
    case "briefing": { const made = out.recommendations.map((r: any) => create("recommendation", { ...r, minutes: r.minutes ? Math.min(600, Math.max(1, Math.round(r.minutes))) : null, to: page(r.to), origin: "ai" })); note("Reviewed the week", `${made.length} suggestions`); return { type: "recommendation", ids: made.map((m: any) => m.id) }; }
    case "image_prompt": return out;
  }
}
export function job(id: string) {
  const j = db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, any> | undefined;
  return j ? { id: j.id, task: j.task, state: j.state as "running" | "done" | "failed", output: j.output ? JSON.parse(j.output) : null, error: j.error, provider: j.provider, model: j.model, started_at: j.started_at, ended_at: j.ended_at } : null;
}
export const cancel = (id: string) => { live.get(id)?.abort(); return live.has(id); };
/** Before the app closes: stop the writing, so no Claude process is left behind using up the plan */
export async function stopAll() { closing = true; for (const c of live.values()) c.abort(); for (let i = 0; live.size && i < 40; i++) await new Promise((r) => setTimeout(r, 50)); }
export const usage = () => db.prepare("SELECT task, COUNT(*) AS runs, SUM(state = 'failed') AS failed, SUM(cost) AS cost, AVG((julianday(ended_at) - julianday(started_at)) * 86400) AS seconds FROM jobs GROUP BY task").all();
