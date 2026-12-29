import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { z, ZodError } from "zod";
import { config, redact, ROOT } from "./config.ts";
import * as store from "./db.ts";
import { guard, login, logout, needsPassword, signedIn } from "./auth.ts";
import { aiStatus, AIError } from "./ai/provider.ts";
import * as jobs from "./ai/jobs.ts";
import { TASKS, type TaskName } from "./ai/tasks.ts";
import { addDays, daily, iceScore, patterns, performance, today, totals } from "./numbers.ts";
import { fill } from "./plan.ts";
import * as weekly from "./weekly.ts";
import { SourceError } from "./sources/http.ts";
import * as apple from "./sources/appstore.ts";
import { parseMetrics } from "./sources/csv.ts";
import { generateImage, imageStatus, saveFile } from "./sources/images.ts";
import { campaignStatus, day, METRICS, TYPES, type MetricKey, type TypeName } from "../shared/schema.ts";

export const app = new Hono();
const isType = (t: string): t is TypeName => Object.hasOwn(TYPES, t);

app.use("*", async (c, next) => { await next(); c.header("x-content-type-options", "nosniff"); c.header("referrer-policy", "no-referrer"); c.header("x-frame-options", "DENY"); });
app.use("/api/*", guard);
app.use("/api/*", bodyLimit({ maxSize: 25 * 1024 * 1024, onError: (c) => c.json({ error: "That file is over 25 MB." }, 413) }));
app.onError((e, c) => {
  if (e instanceof ZodError) return c.json({ error: e.issues.slice(0, 3).map((i) => `${i.path.join(".") || "Input"}: ${i.message}`).join(". ") }, 400);
  if (e instanceof SyntaxError) return c.json({ error: "That request couldn’t be read." }, 400);
  if (e instanceof AIError || e instanceof SourceError) return c.json({ error: e.message }, 422);
  console.error(redact(e.stack ?? String(e)));
  return c.json({ error: "Something broke on the server. Its log has the details." }, 500);
});

app.get("/api/session", (c) => c.json({ needs_password: needsPassword, signed_in: !needsPassword || signedIn(getCookie(c, "growth")) }));
app.post("/api/login", async (c) => login(c, z.object({ password: z.string().max(500) }).parse(await c.req.json()).password));
app.post("/api/logout", logout);

// ── Overview ──
app.get("/api/summary", (c) => {
  const t = today(), content = store.list("content"), exps = store.list("experiment"), camps = store.list("campaign").map((x) => ({ ...x, status: campaignStatus(x, t) }));
  const numbers = Object.fromEntries((Object.keys(METRICS) as MetricKey[]).map((k) => [k, { now: totals(k, addDays(t, -27), t), before: totals(k, addDays(t, -55), addDays(t, -28)) }]));
  // This week's own suggestions come before the ones it started with
  const recs = store.list("recommendation").filter((r) => r.status === "open"), week = new Date(Date.now() - 7 * 864e5).toISOString(), fresh = (r: (typeof recs)[number]) => r.origin !== "seed" && r.created_at > week;
  const open = (x: { status: string }) => ["idea", "draft", "approved"].includes(x.status);
  return c.json({
    today: t, numbers, performance: performance(), patterns: patterns(),
    campaign: camps.filter((x) => x.status === "live").sort((a, b) => (a.ends ?? "9").localeCompare(b.ends ?? "9"))[0] ?? camps.filter((x) => x.status === "planned" && x.starts).sort((a, b) => a.starts!.localeCompare(b.starts!))[0] ?? null,
    today_content: content.filter((x) => x.scheduled_for === t && x.status !== "parked"),
    overdue: content.filter((x) => open(x) && x.scheduled_for && x.scheduled_for < t),
    upcoming: content.filter((x) => open(x) && x.scheduled_for && x.scheduled_for > t && x.scheduled_for <= addDays(t, 7)).sort((a, b) => a.scheduled_for!.localeCompare(b.scheduled_for!)),
    needs_numbers: performance().filter((p) => p.published_on && p.published_on <= addDays(t, -7) && p.read < addDays(p.published_on, 7)).map(({ id, title, published_on }) => ({ id, title, published_on })),
    counts: { idea: 0, draft: 0, approved: 0, published: 0, parked: 0, ...Object.fromEntries(Object.entries(Object.groupBy(content, (x) => x.status)).map(([k, v]) => [k, v!.length])) },
    running: exps.filter((x) => x.status === "running"), next_experiment: exps.filter((x) => x.status === "backlog").sort((a, b) => iceScore(b) - iceScore(a))[0] ?? null,
    recommendations: [...recs.filter(fresh).reverse(), ...recs.filter((r) => !fresh(r))], log: store.logs(12),
  });
});
app.get("/api/status", (c) => c.json({
  ai: aiStatus(), images: imageStatus(), posthog: { ready: !!config.posthog.key, project: config.posthog.project, last: store.kv.get("sync_posthog") },
  app_store: { ...apple.ascStatus(), last_sales: store.kv.get("sync_sales"), last_reviews: store.kv.get("sync_reviews") }, password: needsPassword, usage: jobs.usage(),
}));
app.get("/api/note", (c) => c.json({ text: store.kv.get("owner_note") ?? "" }));
app.put("/api/note", async (c) => { store.kv.set("owner_note", z.object({ text: z.string().max(4000) }).parse(await c.req.json()).text); return c.json({ ok: true }); });

// ── AI ──
app.post("/api/ai/:task", async (c) => {
  const name = c.req.param("task");
  if (!Object.hasOwn(TASKS, name)) return c.json({ error: "No such task." }, 404);
  return c.json({ job: jobs.start(name as TaskName, await c.req.json()) }, 202);
});
app.get("/api/jobs/:id", (c) => { const j = jobs.job(c.req.param("id")); return j ? c.json(j) : c.json({ error: "No such job." }, 404); });
app.delete("/api/jobs/:id", (c) => c.json({ stopped: jobs.cancel(c.req.param("id")) }));

// ── Numbers ──
app.get("/api/metrics", (c) => { const q = c.req.query(); return c.json(store.metrics({ from: q.from, to: q.to, key: q.key as MetricKey | undefined, content_id: q.content_id })); });
app.get("/api/metrics/daily", (c) => { const q = c.req.query(); return c.json(daily(store.metrics({ from: q.from, to: q.to })).filter((r) => !r.content_id)); });
app.post("/api/metrics", async (c) => {
  const rows = z.array(z.record(z.string(), z.unknown())).min(1).max(5000).parse(await c.req.json());
  // The browser can type numbers in or import a file; only a sync may call them connected
  if (rows.some((r) => r.source === "connected")) return c.json({ error: "Only a sync can add connected numbers." }, 400);
  return c.json(store.transaction(() => rows.map(store.putMetric)), 201);
});
app.delete("/api/metrics/:id", (c) => (store.removeMetric(c.req.param("id")) ? c.json({ ok: true }) : c.json({ error: "Already gone." }, 404)));
// ?keys=views,,likes says what each column after the date is, blank to leave it out, when the headings can't
app.post("/api/metrics/preview", async (c) => c.json(parseMetrics(await c.req.text(), c.req.query("keys")?.split(",").map((k) => (Object.hasOwn(METRICS, k) ? (k as MetricKey) : null)))));
app.post("/api/sync/:source", async (c) => {
  const name = c.req.param("source");
  if (!Object.hasOwn(weekly.syncs, name)) return c.json({ error: "No such source." }, 404);
  return c.json(await weekly.sync(name));
});

// ── The Monday routine ──
app.get("/api/weekly", (c) => c.json(weekly.view()));
app.post("/api/weekly", async (c) => { const o = z.object({ again: z.boolean().default(false) }).parse(await c.req.json()); return c.json(weekly.opened(o.again)); });
app.patch("/api/weekly", async (c) => { const o = z.object({ on: z.boolean().optional(), seen: z.literal(true).optional() }).parse(await c.req.json()); if (o.on !== undefined) weekly.turn(o.on); if (o.seen) weekly.seen(); return c.json(weekly.view()); });
app.post("/api/keywords/:id/rank", async (c) => c.json(await apple.checkRank(c.req.param("id"))));
app.get("/api/lookup", async (c) => c.json(await apple.lookup((c.req.query("ids") ?? "").split(","), /^[a-z]{2}$/.test(c.req.query("country") ?? "") ? c.req.query("country")! : "us")));

// ── Calendar ──
app.post("/api/plan", async (c) => {
  const o = z.object({ from: day, days: z.number().int().min(1).max(92), per_week: z.number().int().min(1).max(7).default(7), save: z.boolean().default(false) }).parse(await c.req.json());
  const plan = fill(store.list("content"), o.from, o.days, o.per_week, store.list("campaign"));
  if (o.save && plan.length) { store.transaction(() => plan.forEach((p) => store.update("content", p.id, { scheduled_for: p.scheduled_for }, "Filled the calendar"))); store.note("Filled the calendar", `${plan.length} days`); }
  return c.json(plan);
});

// ── Pictures ──
app.post("/api/images", async (c) => {
  const o = z.object({ prompt: z.string().min(3).max(4000), ratio: z.enum(["1:1", "4:5", "9:16", "16:9"]).default("1:1"), name: z.string().max(200).default("") }).parse(await c.req.json());
  const { provider, ...f } = await generateImage(o.prompt, o.ratio);
  return c.json(store.create("asset", { name: o.name || o.prompt.slice(0, 60), kind: "image", prompt: o.prompt, provider, ...f }), 201);
});
app.post("/api/files", async (c) => {
  const f = (await c.req.parseBody().catch(() => ({}) as Record<string, unknown>)).file;
  if (!(f instanceof File)) return c.json({ error: "Choose a picture." }, 400);
  return c.json(saveFile(Buffer.from(await f.arrayBuffer())), 201);
});
app.get("/api/files/:name", (c) => {
  const name = c.req.param("name");
  if (!/^[\w-]+\.(png|jpg|webp)$/.test(name)) return c.json({ error: "Not found." }, 404);
  const path = [resolve(config.dataDir, "files", name), resolve(config.dataDir, "trash", name), resolve(ROOT, "seed/images", name)].find(existsSync);
  if (!path) return c.json({ error: "Not found." }, 404);
  return c.body(new Uint8Array(readFileSync(path)), 200, { "content-type": name.endsWith("jpg") ? "image/jpeg" : name.endsWith("png") ? "image/png" : "image/webp", "cache-control": "private, max-age=31536000, immutable" });
});

// ── Everything, to keep or move ──
app.get("/api/export", (c) => {
  c.header("content-disposition", `attachment; filename="sinced-growth-${today()}.json"`);
  return c.json({ made: new Date().toISOString(), records: Object.fromEntries((Object.keys(TYPES) as TypeName[]).map((t) => [t, store.list(t)])), metrics: store.metrics(), note: store.kv.get("owner_note"),
    // Earlier versions, and which pictures to copy from the data folder: they aren’t in this file
    revisions: store.allRevisions(), files: readdirSync(resolve(config.dataDir, "files")) });
});

// ── Records. Last, because the paths are the most general ──
app.get("/api/r/:type", (c) => { const t = c.req.param("type"); return isType(t) ? c.json(store.list(t)) : c.json({ error: "No such type." }, 404); });
app.get("/api/r/:type/:id", (c) => { const { type, id } = c.req.param(); const r = isType(type) ? store.get(type, id) : null; return r ? c.json(r) : c.json({ error: "Not found." }, 404); });
app.post("/api/r/:type", async (c) => { const t = c.req.param("type"); return isType(t) ? c.json(store.create(t, await c.req.json()), 201) : c.json({ error: "No such type." }, 404); });
app.patch("/api/r/:type/:id", async (c) => {
  const { type, id } = c.req.param();
  const { if_updated_at: since, ...patch } = z.looseObject({ if_updated_at: z.iso.datetime().optional() }).parse(await c.req.json());
  // Two tabs: a field someone else changed after this tab last looked is not written over
  if (isType(type) && since) { const fields = store.clashes(type, id, patch, since); if (fields.length) return c.json({ error: "This was changed somewhere else, so yours wasn’t saved over it.", fields, record: store.get(type, id) }, 409); }
  const r = isType(type) ? store.update(type, id, patch) : null;
  return r ? c.json(r) : c.json({ error: "Not found. It may have been deleted." }, 404);
});
app.delete("/api/r/:type/:id", (c) => { const { type, id } = c.req.param(); return isType(type) && store.remove(type, id) ? c.json({ ok: true }) : c.json({ error: "Already gone." }, 404); });
app.post("/api/r/:type/:id/undelete", (c) => { const { type, id } = c.req.param(); return isType(type) && store.undelete(type, id) ? c.json(store.get(type, id)) : c.json({ error: "Not found." }, 404); });
app.get("/api/r/:type/:id/revisions", (c) => c.json(store.revisions(c.req.param("id"))));
app.post("/api/r/:type/:id/revert/:n", (c) => {
  const { type, id, n } = c.req.param(), rev = store.revisions(id).find((r) => r.n === Number(n));
  const r = isType(type) && rev ? store.update(type, id, rev.data, "Went back to an earlier version") : null;
  return r ? c.json(r) : c.json({ error: "Not found. It may have been deleted." }, 404);
});
app.post("/api/r/:type/:id/undo/:n", (c) => {
  const { type, id, n } = c.req.param(), r = isType(type) ? store.undo(type, id, Number(n)) : null;
  return r ? c.json({ record: r.rec, left: r.left }) : c.json({ error: "Not found. It may have been deleted." }, 404);
});
app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

// OUT_DIR reads the same way as in vite.config.ts
const built = resolve(ROOT, "web", process.env.OUT_DIR || "../dist"), dist = relative(process.cwd(), built) || ".";
app.use("/*", serveStatic({ root: dist }));
app.get("*", (c) => { const f = resolve(built, "index.html"); return existsSync(f) ? c.html(readFileSync(f, "utf8")) : c.text("Run npm run build first.", 503); });
