import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fakeClaude, finished, http, sleep } from "./helpers.ts";

const claude = await fakeClaude();
const { config } = await import("../server/config.ts"), store = await import("../server/db.ts"), weekly = await import("../server/weekly.ts");
const real = globalThis.fetch; after(() => { globalThis.fetch = real; });
const one = { recommendations: [{ title: "Do the thing", why: "Because.", action: "Start.", kind: "test", evidence: ["one"], confidence: "low", minutes: 5, to: "" }] };
const settled = async () => { for (let i = 0; i < 200; i++) { const v = weekly.view(); if (v.state !== "running") return v; await sleep(30); } throw new Error("never settled"); };
const made = () => store.list("recommendation").length;
// 4 January 2027 is a Monday

test("a workspace first opened midweek waits for its first Monday", async () => {
  claude.set({ data: one });
  assert.equal(weekly.opened(false, "2026-12-30").state, "quiet"); assert.equal(weekly.opened(false, "2027-01-03").state, "quiet"); assert.equal(made(), 0);
});
test("the first opening of a new week reviews once, however often it's opened", async () => {
  assert.equal(weekly.opened(false, "2027-01-05").state, "running"); weekly.opened(false, "2027-01-05");
  const v = await settled(); assert.deepEqual([v.state, v.suggestions, made()], ["done", 1, 1]);
  assert.equal(weekly.opened(false, "2027-01-10").state, "done"); assert.equal(made(), 1);
  assert.equal((await http("PATCH", "/api/weekly", { seen: true })).json.state, "quiet"); weekly.opened(false, "2027-01-10"); assert.equal(made(), 1);
});
test("off means off, and on again picks the week up", async () => {
  await http("PATCH", "/api/weekly", { on: false }); assert.equal(weekly.opened(false, "2027-01-11").state, "quiet"); assert.equal(made(), 1);
  await http("PATCH", "/api/weekly", { on: true }); weekly.opened(false, "2027-01-11"); assert.equal((await settled()).state, "done"); assert.equal(made(), 2);
});
test("numbers that don't arrive are named, and the review still happens", async () => {
  config.posthog.key = "k"; globalThis.fetch = (async () => new Response("{}", { status: 401 })) as typeof fetch;
  weekly.opened(false, "2027-01-18"); const v = await settled();
  assert.equal(v.state, "done"); assert.equal(v.fetched.length, 0); assert.equal(v.missed[0]!.label, "App numbers"); assert.ok(v.missed[0]!.error.length > 10);
  config.posthog.key = "";
});
test("a failed review says why, and can be tried again in the same week", async () => {
  claude.set({ error: "Nope" }); weekly.opened(false, "2027-01-25"); let v = await settled(); assert.equal(v.state, "failed"); assert.ok(v.error);
  assert.equal(weekly.opened(false, "2027-01-26").state, "failed");
  claude.set({ data: one }); const n = made(); assert.equal((await http("POST", "/api/weekly", { again: true })).json.state, "running"); v = await settled(); assert.equal(v.state, "done"); assert.equal(made(), n + 1);
  await finished(v.job!);
});
test("closed halfway through fetching, it says so instead of waiting forever", () => {
  store.kv.set("weekly", JSON.stringify({ week: "2027-02-01", phase: "fetching", fetched: [], missed: [], job: null, error: null, seen: false }));
  const v = weekly.view(); assert.equal(v.state, "failed"); assert.match(v.error!, /closed before/);
});
