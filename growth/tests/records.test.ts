import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dir, http } from "./helpers.ts";
const store = await import("../server/db.ts");
const { seed } = await import("../server/seed.ts");
const { TYPES } = await import("../shared/schema.ts");
const { addDays, today } = await import("../server/numbers.ts");

// type: [the least it takes, a change, something it must refuse]
const SAMPLES: Record<keyof typeof TYPES, [object, Record<string, unknown>, object]> = {
  content: [{ title: "A", platform: "reel", territory: "odd" }, { hook: "It’s been 9 years" }, { status: "viral" }],
  campaign: [{ name: "A" }, { messaging: ["one", "two"] }, { starts: "soon" }],
  experiment: [{ name: "A" }, { impact: 5 }, { impact: 9 }],
  strategy: [{ kind: "pillar", title: "A" }, { facts: [{ label: "Job", value: "x" }] }, { source_url: "javascript:alert(1)" }],
  keyword: [{ term: "days since" }, { rank: 12 }, { relevance: 0 }],
  listing: [{ name: "A" }, { subtitle: "Count since" }, { screenshots: "none" }],
  review: [{ rating: 5, on: "2026-12-01" }, { theme: "widgets" }, { on: "2026-02-30" }],
  asset: [{ name: "A", kind: "card" }, { params: { theme: "waves" } }, { kind: "film" }],
  recommendation: [{ title: "A" }, { status: "done" }, { confidence: "certain" }],
  message: [{ role: "you", body: "Hi" }, { body: "Hello" }, { role: "system" }],
};

for (const [type, [least, change, wrong]] of Object.entries(SAMPLES)) test(`${type}: make, change, refuse, delete, bring back, go back`, async () => {
  const made = await http("POST", `/api/r/${type}`, { ...least, id: "mine", created_at: "1999", nonsense: 1 });
  assert.equal(made.status, 201);
  const { id } = made.json, path = `/api/r/${type}/${id}`;
  assert.notEqual(id, "mine"); assert.ok(!("nonsense" in made.json));
  assert.deepEqual((await http("GET", path)).json, made.json);

  const [field, value] = Object.entries(change)[0]!, before = made.json[field];
  assert.deepEqual((await http("PATCH", path, change)).json[field], value);
  const bad = await http("PATCH", path, { ...change, ...wrong });
  assert.equal(bad.status, 400); assert.match(bad.json.error, new RegExp(Object.keys(wrong)[0]!));
  assert.deepEqual((await http("GET", path)).json[field], value, "a refused change leaves the record alone");
  await http("PATCH", path, change);
  const revs = (await http("GET", `${path}/revisions`)).json;
  assert.equal(revs.length, 1, "saving the same thing twice makes no version");

  assert.deepEqual((await http("POST", `${path}/revert/${revs[0].n}`)).json[field], before);
  assert.equal((await http("GET", `${path}/revisions`)).json.length, 2, "going back can itself be undone");

  assert.equal((await http("DELETE", path)).status, 200);
  assert.equal((await http("GET", path)).status, 404);
  assert.equal((await http("DELETE", path)).status, 404);
  assert.equal((await http("PATCH", path, change)).status, 404);
  assert.equal((await http("POST", `${path}/revert/${revs[0].n}`)).status, 404);
  assert.ok(!(await http("GET", `/api/r/${type}`)).json.some((r: { id: string }) => r.id === id));
  assert.deepEqual((await http("POST", `${path}/undelete`)).json[field], before);
});

test("records are only reachable under their own type, and broken requests are 4xx", async () => {
  const { json } = await http("POST", "/api/r/listing", { name: "L" });
  assert.equal((await http("GET", `/api/r/content/${json.id}`)).status, 404);
  assert.equal((await http("GET", "/api/r/__proto__")).status, 404);
  assert.equal((await http("POST", "/api/r/content", "{oops")).status, 400);
  assert.equal((await http("PATCH", `/api/r/listing/${json.id}`, [1])).status, 400);
  assert.equal((await http("POST", "/api/r/constructor", {})).status, 404);
});

test("seeding again never overwrites an edit or brings back something deleted", async () => {
  const s = join(dir, "seed"); mkdirSync(s);
  writeFileSync(join(s, "content-1.json"), JSON.stringify([{ id: "s1", title: "One", platform: "post", territory: "odd" }, { id: "s2", title: "Two", platform: "post", territory: "odd" }]));
  writeFileSync(join(s, "metrics.json"), JSON.stringify([{ on: "2020-01-01", key: "installs", value: 3, source: "manual" }, { on: "2020-01-02", key: "installs", value: 4, source: "manual" }]));
  assert.equal(seed(s), 4);
  assert.equal(store.get("content", "s1")!.origin, "seed");
  store.update("content", "s1", { title: "Mine" }); store.remove("content", "s2");
  const [a, b] = store.metrics({ to: "2020-12-31" });
  store.putMetric({ ...a, value: 99 }); store.removeMetric(b!.id);
  assert.equal(seed(s), 0);
  assert.equal(store.get("content", "s1")!.title, "Mine"); assert.equal(store.get("content", "s2"), null);
  assert.deepEqual(store.metrics({ to: "2020-12-31" }).map((m) => m.value), [99]);

  writeFileSync(join(s, "content-2.json"), JSON.stringify([{ id: "s3", title: "Three", platform: "post", territory: "odd" }, { id: "s4", title: "" }]));
  assert.throws(() => seed(s), /content-2\.json, s4/);
  assert.equal(store.get("content", "s3"), null, "a broken seed file adds nothing at all");
});

test("the real seed files all fit the schema", () => { seed(); assert.equal(seed(), 0); });

test("numbers: one per day and source, the most direct source wins, guesses never reach a total", async () => {
  const t = today(), put = (rows: object[]) => http("POST", "/api/metrics", rows);
  await put([{ on: t, key: "page_views", value: 10, source: "manual" }]);
  await put([{ on: t, key: "page_views", value: 12, source: "manual" }, { on: t, key: "page_views", value: 500, source: "estimate" }, { on: addDays(t, -1), key: "page_views", value: 900, source: "example" }]);
  const now = async (k: string) => (await http("GET", "/api/summary")).json.numbers[k].now;
  assert.deepEqual([(await now("page_views")).value, (await now("page_views")).source], [12, "manual"]);
  store.putMetric({ on: t, key: "page_views", value: 40, source: "connected" });
  assert.deepEqual([(await now("page_views")).value, (await now("page_views")).source], [40, "connected"]);
  await put([{ on: t, key: "tips", value: 5, source: "example" }]);
  assert.equal(await now("tips"), null, "only a made-up number means no number");
  assert.ok((await http("GET", "/api/metrics/daily")).json.every((m: { source: string }) => !["estimate", "example"].includes(m.source)));

  const faked = await put([{ on: t, key: "saves", value: 1, source: "manual" }, { on: t, key: "likes", value: 1, source: "connected" }]);
  assert.equal(faked.status, 400); assert.equal(store.metrics({ key: "saves" }).length, 0);
  for (const wrong of [{ value: -1 }, { value: "7" }, { on: "2026-13-01" }, { key: "vibes" }, { source: "trust me" }])
    assert.equal((await put([{ on: t, key: "saves", value: 1, source: "manual" }, { on: t, key: "likes", value: 1, source: "manual", ...wrong }])).status, 400);
  assert.equal(store.metrics({ key: "saves" }).length, 0, "one bad row refuses them all");
});

test("a month’s figure is never added to the days inside it", async () => {
  const { totals } = await import("../server/numbers.ts"), t = today(), put = (rows: object[]) => http("POST", "/api/metrics", rows);
  await put([{ on: addDays(t, -9), key: "milestones", value: 40, source: "manual", note: `30 days to ${addDays(t, -9)}` }]);
  assert.deepEqual([totals("milestones", addDays(t, -27), t)!.value, totals("milestones", addDays(t, -27), t)!.covers], [40, 30]);
  await put([{ on: addDays(t, -2), key: "milestones", value: 2, source: "manual" }, { on: t, key: "milestones", value: 3, source: "manual" }]);
  assert.equal(totals("milestones", addDays(t, -27), t)!.value, 5);
});

test("a post’s running totals are not added to each other", async () => {
  const t = today(), post = store.create("content", { title: "P", platform: "reel", territory: "odd", status: "published" });
  for (const [ago, value] of [[40, 100], [10, 300], [2, 450]] as const) store.putMetric({ on: addDays(t, -ago), key: "views", value, source: "manual", content_id: post.id });
  const { json } = await http("GET", "/api/summary");
  assert.equal(json.numbers.views.now.value, 350); assert.equal(json.numbers.views.before.value, 100);
  assert.equal(json.performance.find((p: { id: string }) => p.id === post.id).numbers.views, 450);
});

test("filling the calendar", async () => {
  for (const c of store.list("content")) store.remove("content", c.id);
  const from = "2031-01-06"; // a Monday
  const make = (o: object) => store.create("content", { title: "x", platform: "post", territory: "odd", ...o }).id;
  const fixed = make({ scheduled_for: "2031-01-07", territory: "humour" }), parked = make({ status: "parked" }), out = make({ status: "published" });
  const ids = ["humour", "humour", "time", "demo", "humour", "time"].map((territory) => make({ territory }));
  const best = make({ territory: "humour", status: "approved", starred: true }), big = make({ territory: "stats", effort: "L" });
  const plan = (await http("POST", "/api/plan", { from, days: 9 })).json as { id: string; scheduled_for: string }[];
  assert.ok(!store.get("content", best)!.scheduled_for, "a preview saves nothing");
  const on = Object.fromEntries(plan.map((p) => [p.scheduled_for, p.id]));
  assert.equal(new Set(plan.map((p) => p.id)).size, plan.length);
  assert.ok(!on["2031-01-07"] && !plan.some((p) => [fixed, parked, out].includes(p.id)));
  assert.notEqual(store.get("content", on["2031-01-06"]!)!.territory, "humour", "even the favourite waits rather than sit beside its own kind");
  assert.ok([0, 6].includes(new Date(plan.find((p) => p.id === big)!.scheduled_for + "T12:00Z").getUTCDay()));
  await http("POST", "/api/plan", { from, days: 9, save: true });
  assert.ok(ids.concat(best).every((id) => store.get("content", id)!.scheduled_for === (plan.find((p) => p.id === id)?.scheduled_for ?? null)));
  assert.equal((await http("POST", "/api/plan", { from: "2031-02-31", days: 9 })).status, 400);
  const three = (await http("POST", "/api/plan", { from: "2031-02-03", days: 7, per_week: 3 })).json;
  assert.ok(three.length <= 3);
});

test("the export holds every record, number, version, note and picture name, and no secret", async () => {
  await http("PUT", "/api/note", { text: "Remember the bread maker" });
  store.kv.set("cookie_secret", "do-not-export-me");
  const c = store.create("content", { title: "Old", platform: "post", territory: "odd" }); store.update("content", c.id, { title: "New" });
  const { json, text } = await http("GET", "/api/export");
  assert.deepEqual(Object.keys(json.records), Object.keys(TYPES));
  for (const t of Object.keys(TYPES) as (keyof typeof TYPES)[]) assert.deepEqual(json.records[t], JSON.parse(JSON.stringify(store.list(t))));
  assert.equal(json.metrics.length, store.metrics().length); assert.equal(json.note, "Remember the bread maker");
  assert.ok(json.revisions.some((r: any) => r.record_id === c.id && r.data.title === "Old"));
  assert.ok(Array.isArray(json.files)); assert.ok(!text.includes("do-not-export-me"));
});
