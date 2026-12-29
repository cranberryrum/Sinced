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
  assert.equal((await http("POST", "/api/r/content", "{oops", { "content-type": "application/json" })).status, 400);
  assert.equal((await http("PATCH", `/api/r/listing/${json.id}`, [1])).status, 400);
  assert.equal((await http("POST", "/api/r/constructor", {})).status, 404);
});

test("typing makes one earlier version, and nothing with a reason, or the first, is ever dropped", () => {
  const c = store.create("content", { title: "T", platform: "post", territory: "odd", caption: "first" });
  for (let i = 0; i < 80; i++) store.update("content", c.id, { caption: `draft ${i}` });
  assert.deepEqual(store.revisions(c.id).map((r) => r.data.caption), ["first"]);
  store.update("content", c.id, { hook: "h" }); store.update("content", c.id, { caption: "again" });
  assert.equal(store.revisions(c.id).length, 3, "another field is another version");
  for (let i = 0; i < 70; i++) store.update("content", c.id, { caption: `ai ${i}` }, "Shorter");
  const all = store.revisions(c.id); assert.equal(all.length, 73); assert.equal(all.at(-1)!.data.caption, "first");
  store.db.prepare("UPDATE records SET updated_at = ? WHERE id = ?").run(new Date(Date.now() - 11 * 60_000).toISOString(), c.id);
  store.update("content", c.id, { caption: "x" }); assert.equal(store.revisions(c.id).length, 74);
});

test("two tabs: a field changed since is refused with the newer record, anything else goes through", async () => {
  const { json: c } = await http("POST", "/api/r/content", { title: "T", platform: "post", territory: "odd", beats: [] }), path = `/api/r/content/${c.id}`, beat = (say: string) => [{ label: "", say, show: "" }];
  const b = (await http("PATCH", path, { beats: beat("tab b"), if_updated_at: c.updated_at })).json;
  await http("PATCH", path, { beats: beat("tab b, more"), if_updated_at: b.updated_at });
  const no = await http("PATCH", path, { beats: beat("tab a"), starred: true, if_updated_at: c.updated_at });
  assert.equal(no.status, 409); assert.deepEqual(no.json.fields, ["beats"]); assert.equal(no.json.record.beats[0].say, "tab b, more"); assert.equal(no.json.record.starred, false, "all or nothing");
  assert.equal((await http("PATCH", path, { beats: beat("x"), if_updated_at: b.updated_at })).status, 409, "even when both saves share one version");
  assert.equal((await http("PATCH", path, { starred: true, if_updated_at: c.updated_at })).status, 200, "another field");
  assert.equal((await http("PATCH", path, { beats: beat("tab b, more"), if_updated_at: c.updated_at })).status, 200, "the same words");
  assert.equal((await http("PATCH", path, { beats: beat("mine"), if_updated_at: no.json.record.updated_at })).status, 200);
  assert.equal((await http("PATCH", path, { beats: beat("no check") })).status, 200);
  assert.equal((await http("PATCH", path, { if_updated_at: "yesterday" })).status, 400);
});

test("Today: dates decide which campaign is on, what still needs numbers, and which suggestions come first", async () => {
  const t = today(), sum = async () => (await http("GET", "/api/summary")).json;
  for (const c of store.list("campaign")) store.remove("campaign", c.id);
  const next = store.create("campaign", { name: "Next", status: "live", starts: addDays(t, 3) }), on = store.create("campaign", { name: "On", status: "planned", starts: addDays(t, -6), ends: addDays(t, 6) });
  store.create("campaign", { name: "Over", status: "live", starts: addDays(t, -30), ends: addDays(t, -1) });
  assert.deepEqual([(await sum()).campaign.id, (await sum()).campaign.status], [on.id, "live"]);
  store.remove("campaign", on.id); assert.deepEqual([(await sum()).campaign.id, (await sum()).campaign.status], [next.id, "planned"]);
  const out = (ago: number | null) => store.create("content", { title: `Out ${ago}`, platform: "post", territory: "odd", status: "published", published_on: ago === null ? null : addDays(t, -ago) });
  const [seven, , , read] = [out(7), out(6), out(null), out(20)]; store.putMetric({ on: t, key: "comments", value: 3, source: "manual", content_id: read!.id });
  assert.deepEqual((await sum()).needs_numbers, [{ id: seven!.id, title: "Out 7", published_on: addDays(t, -7) }]);
  // A reading from the first day doesn’t count as the week-old one
  store.putMetric({ on: addDays(t, -7), key: "likes", value: 9, source: "manual", content_id: seven!.id }); assert.equal((await sum()).needs_numbers.length, 1);
  store.putMetric({ on: t, key: "likes", value: 90, source: "manual", content_id: seven!.id }); assert.equal((await sum()).needs_numbers.length, 0);
  for (const r of store.list("recommendation")) store.remove("recommendation", r.id);
  const rec = (title: string, origin: string) => store.create("recommendation", { title, origin }); rec("seed 1", "seed"); rec("seed 2", "seed"); const old = rec("old ai", "ai"); rec("ai", "ai"); rec("mine", "you");
  store.db.prepare("UPDATE records SET created_at = ? WHERE id = ?").run(new Date(Date.now() - 8 * 864e5).toISOString(), old.id);
  assert.deepEqual((await sum()).recommendations.map((r: any) => r.title), ["mine", "ai", "old ai", "seed 1", "seed 2"]);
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

test("a newer starting plan reaches pieces nobody has touched, and only those", () => {
  const s = join(dir, "seed-newer"); mkdirSync(s);
  const put = (hook: string) => writeFileSync(join(s, "content-1.json"), JSON.stringify(["n1", "n2", "n3"].map((id) => ({ id, title: id, platform: "reel", territory: "odd", hook }))));
  put("first"); assert.equal(seed(s), 3);
  store.db.prepare("UPDATE records SET created_at = ?, updated_at = ? WHERE id LIKE 'n_'").run("2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z");
  store.update("content", "n2", { hook: "mine" }); store.remove("content", "n3");
  put("second"); assert.equal(seed(s), 1); assert.equal(seed(s), 0);
  assert.equal(store.get("content", "n1")!.hook, "second"); assert.equal(store.get("content", "n2")!.hook, "mine"); assert.equal(store.get("content", "n3"), null);
  assert.equal(store.revisions("n1")[0]!.data.hook, "first", "what it said before can be brought back");
  put("third"); assert.equal(seed(s), 1, "and the next update still arrives");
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
  for (const territory of ["time", "humour", "demo", "odd"]) make({ territory });
  const three = (await http("POST", "/api/plan", { from: "2031-02-03", days: 7, per_week: 3 })).json;
  assert.equal(three.length, 3);
  assert.ok(three.every((p: { scheduled_for: string }) => [2, 4, 0].includes(new Date(p.scheduled_for + "T12:00Z").getUTCDay())), "Tuesday, Thursday and Sunday");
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
