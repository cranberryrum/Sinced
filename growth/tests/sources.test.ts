import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { dir, http } from "./helpers.ts";
const { config } = await import("../server/config.ts");
const store = await import("../server/db.ts");
const { addDays, today, totals } = await import("../server/numbers.ts");

const SECRET = "phx_SECRET_1234567890", pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const p8 = join(dir, "AuthKey.p8"); writeFileSync(p8, pair.privateKey.export({ type: "pkcs8", format: "pem" }));
const real = globalThis.fetch; let calls: { url: URL; init: any }[] = [];
const answer = (f: (url: URL, init: any) => Response | Promise<Response>) => { calls = []; globalThis.fetch = (async (u: any, init: any) => { const url = new URL(u); calls.push({ url, init }); return f(url, init); }) as typeof fetch; };
const logs: string[] = []; const err = console.error; console.error = (...a) => logs.push(a.join(" "));
afterEach(() => { globalThis.fetch = real; });
process.on("exit", () => { console.error = err; });
const reply = (status: number, body: unknown = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const connect = () => { config.posthog.key = SECRET; Object.assign(config.asc, { issuer: "issuer-1", keyId: "KEY1", keyPath: p8, vendor: "8000" }); };

/** The ways every service can fail. Each must come back as a sentence, not a 500, and never with the key in it */
async function failures(path: string, body: object | undefined, others: [() => Response, RegExp][]) {
  const all: [() => Response | Promise<Response>, RegExp][] = [
    [() => reply(401, SECRET), /refused|401/], [() => reply(429), /too many requests|slow down/i], [() => reply(500), /500/], [() => Promise.reject(new TypeError(`fetch failed ${SECRET}`)), /Couldn’t reach/],
    [() => Promise.reject(Object.assign(new Error("t"), { name: "TimeoutError" })), /too long/], [() => reply(200, "<html>"), /./], [() => reply(200, "null"), /./], ...others];
  for (const [f, says] of all) { answer(f); const r = await http("POST", path, body); assert.equal(r.status, 422, `${path} ${says}: ${r.text}`); assert.match(r.json.error, says); assert.ok(!r.text.includes(SECRET)); }
}

test("nothing connected says how to connect it, and calls nobody", async () => {
  answer(() => { throw new Error("called"); });
  for (const [p, b, says] of [["/api/sync/posthog", undefined, /POSTHOG_PERSONAL_API_KEY/], ["/api/sync/sales", undefined, /ASC_VENDOR_NUMBER/], ["/api/sync/reviews", undefined, /App Store Connect key/], ["/api/images", { prompt: "a towel" }, /OPENAI_API_KEY/]] as const) {
    const r = await http("POST", p, b); assert.equal(r.status, 422); assert.match(r.json.error, says);
  }
  assert.equal(calls.length, 0);
});

test("PostHog: saves counts, fills quiet days with zero, and a second sync changes nothing", async () => {
  connect(); const t = today(), quiet = addDays(t, -3);
  store.putMetric({ on: quiet, key: "installs", value: 17, source: "manual", note: "30 days, from a dashboard" });
  answer((_, init) => {
    const sql = JSON.parse(init.body).query.query as string;
    if (sql.includes("HAVING installed")) return reply(200, { results: [[addDays(t, -1), 1]] });
    if (sql.startsWith("SELECT count()")) return reply(200, { results: [[39, 18, 14]] });
    if (sql.includes("count(DISTINCT")) return reply(200, { results: [[t, 6]] });
    return reply(200, { results: [[addDays(t, -5), "app_installed", 2], [t, "app_installed", 1], [t, "event_created", 4]] });
  });
  const r = await http("POST", "/api/sync/posthog"); assert.equal(r.status, 200, r.text);
  const now = (k: any) => totals(k, addDays(t, -27), t)!;
  assert.deepEqual([now("installs").value, now("installs").source], [3, "connected"], "the hand-entered 17 is replaced, not added");
  assert.deepEqual([now("counters_created").value, now("active_users").value, now("active_users_30d").value, now("widget_share").value], [4, 6, 39, 36]);
  assert.deepEqual(store.metrics({ key: "activated" }).map((m) => [m.on, m.value]), [[addDays(t, -1), 1], [t, 0]]);
  assert.deepEqual([store.metrics({ key: "installs", source: "connected" }).length, store.metrics({ key: "counters_created" }).length, store.metrics({ key: "tips" }).length], [6, 1, 0], "no zeros from before an event was first seen");
  const n = store.metrics().length; await http("POST", "/api/sync/posthog"); assert.equal(store.metrics().length, n);
  assert.equal(calls[0]!.init.headers.authorization, `Bearer ${SECRET}`); assert.ok(!calls[0]!.url.href.includes(SECRET));
  assert.ok(calls.every((c) => { const q = JSON.parse(c.init.body).query.query; return q.includes("'appstore'") && !/INTERVAL 90/.test(q); }));
  assert.ok((await http("GET", "/api/status")).json.posthog.last);
});
test("PostHog failing changes nothing", async () => {
  connect(); const n = JSON.stringify(store.metrics());
  await failures("/api/sync/posthog", undefined, [[() => reply(403), /403/], [() => reply(200, { results: [] }), /no App Store events/], [() => reply(200, { results: "no" }), /shape/], [() => reply(200, { results: [1, 2] }), /shape/], [() => reply(200, { results: [["yesterday", "app_installed", "x"]] }), /shape/]]);
  assert.equal(JSON.stringify(store.metrics()), n);
});

const HEAD = "Provider\tProduct Type Identifier\tUnits\tApple Identifier";
test("App Store sales: a token Apple would accept, gzip reports, days with no report left out", async () => {
  connect(); const y = addDays(today(), -1);
  answer((url) => { const on = url.searchParams.get("filter[reportDate]"); return on === y ? new Response(gzipSync(`${HEAD}\nAPPLE\t1F\t5\t${config.asc.appId}\nAPPLE\t7F\t80\t${config.asc.appId}\n`)) : on === addDays(y, -1) ? new Response(gzipSync(`${HEAD}\nAPPLE\t1F\t9\t1\n`)) : reply(404); });
  const r = await http("POST", "/api/sync/sales"); assert.deepEqual(r.json, { rows: 2 });
  assert.deepEqual(store.metrics({ key: "downloads" }).map((m) => [m.on, m.value, m.source]), [[addDays(y, -1), 0, "connected"], [y, 5, "connected"]]);
  const { url, init } = calls[0]!; assert.equal(url.host, "api.appstoreconnect.apple.com"); assert.equal(url.searchParams.get("filter[vendorNumber]"), "8000");
  const [h, b, sig] = init.headers.authorization.replace("Bearer ", "").split("."), part = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());
  assert.deepEqual(part(h), { alg: "ES256", kid: "KEY1", typ: "JWT" });
  const claims = part(b); assert.equal(claims.iss, "issuer-1"); assert.equal(claims.aud, "appstoreconnect-v1"); assert.ok(claims.exp - claims.iat <= 1200);
  assert.ok(verify("sha256", Buffer.from(`${h}.${b}`), { key: createPublicKey(pair.publicKey.export({ type: "spki", format: "pem" })), dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")));
});
test("App Store sales failing never saves a made-up zero", async () => {
  connect(); for (const m of store.metrics({ key: "downloads" })) store.removeMetric(m.id);
  await failures("/api/sync/sales", undefined, [[() => new Response(new Uint8Array([0x1f, 0x8b, 1, 2])), /broken/]]);
  assert.equal(store.metrics({ key: "downloads" }).length, 0);
  config.asc.keyPath = join(dir, "nope.p8"); answer(() => reply(200)); assert.match((await http("POST", "/api/sync/sales")).json.error, /\.p8/); connect();
});

test("looking up our own app notes its ratings, and nobody else’s", async () => {
  const mine = Number(config.asc.appId);
  answer(() => reply(200, { results: [{ trackId: 5, userRatingCount: 900 }, { trackId: mine, userRatingCount: 12 }] }));
  await http("GET", `/api/lookup?ids=5,${mine}`); await http("GET", `/api/lookup?ids=${mine}&country=in`);
  assert.deepEqual(store.metrics({ key: "ratings" }).map((m) => [m.on, m.value, m.source]), [[today(), 12, "connected"]]);
  answer(() => reply(200, { results: [{ trackId: mine }] })); await http("GET", `/api/lookup?ids=${mine}`);
  assert.equal(store.metrics({ key: "ratings" })[0]!.value, 12, "no count isn’t zero");
});

test("App Store reviews: added once, and a deleted one stays deleted", async () => {
  connect();
  const review = (id: string) => ({ id, attributes: { rating: 5, title: "Good", body: "It’s fine", reviewerNickname: "sam", createdDate: "2026-12-02T10:00:00-08:00", territory: "USA" } });
  answer(() => reply(200, { data: [review("r1"), review("r2")] }));
  await http("POST", "/api/sync/reviews"); await http("POST", "/api/sync/reviews");
  const have = store.list("review"); assert.deepEqual(have.map((r) => [r.external_id, r.on, r.source]), [["r1", "2026-12-02", "app_store_connect"], ["r2", "2026-12-02", "app_store_connect"]]);
  store.remove("review", have[0]!.id); await http("POST", "/api/sync/reviews"); assert.equal(store.list("review").length, 1);
  await failures("/api/sync/reviews", undefined, [[() => reply(403), /403/], [() => reply(200, { data: [{}] }), /shape/]]);
});

test("search position: found, not found, the right country, and failures", async () => {
  const k = store.create("keyword", { term: "days since", locale: "zh-Hans-CN" }), path = `/api/keywords/${k.id}/rank`;
  answer(() => reply(200, { results: [{ trackId: 1 }, { trackId: Number(config.asc.appId) }] }));
  const r = (await http("POST", path)).json; assert.deepEqual([r.rank, r.rank_history], [2, [{ on: today(), rank: 2 }]]);
  assert.equal(calls[0]!.url.searchParams.get("country"), "cn"); assert.equal(calls[0]!.url.searchParams.get("term"), "days since");
  answer(() => reply(200, { results: [] })); assert.deepEqual((await http("POST", path)).json.rank_history, [{ on: today(), rank: null }]);
  await failures(path, undefined, [[() => reply(403), /slow down/], [() => reply(429), /slow down/]]); assert.equal((await http("POST", "/api/keywords/none/rank")).status, 422);
  answer(() => reply(200, { results: [{ trackId: 5, trackName: "Other" }] }));
  assert.equal((await http("GET", "/api/lookup?ids=5,6;drop&country=IN%26x")).json[0].name, "Other"); assert.equal(calls[0]!.url.searchParams.get("id"), "5"); assert.equal(calls[0]!.url.searchParams.get("country"), "us");
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAC0lEQVR4nGNgQAcAABIAAXfx3nkAAAAASUVORK5CYII=", "base64");
for (const [provider, field, good] of [["openai", "openaiKey", { data: [{ b64_json: PNG.toString("base64") }] }], ["gemini", "geminiKey", { candidates: [{ content: { parts: [{ text: "Here" }, { inlineData: { data: PNG.toString("base64") } }] } }] }]] as const) test(`${provider} pictures`, async () => {
  config.imageProvider = provider; config[field] = SECRET;
  answer(() => reply(200, good));
  const r = await http("POST", "/api/images", { prompt: "a towel", ratio: "4:5" }); assert.equal(r.status, 201, r.text);
  assert.deepEqual([r.json.kind, r.json.width, r.json.height, r.json.provider, r.json.prompt], ["image", 2, 3, provider, "a towel"]);
  assert.equal((await http("GET", `/api/files/${r.json.file}`)).headers.get("content-type"), "image/png");
  assert.ok(!calls[0]!.url.href.includes(SECRET));
  const n = store.list("asset").length, files = readdirSync(join(config.dataDir, "files")).length;
  await failures("/api/images", { prompt: "a towel" }, [[() => reply(200, {}), /no picture/], [() => reply(200, JSON.parse(JSON.stringify(good).replace(PNG.toString("base64"), "aGVsbG8="))), /isn’t a PNG/]]);
  assert.deepEqual([store.list("asset").length, readdirSync(join(config.dataDir, "files")).length], [n, files]);
  config[field] = "";
});

test("uploads: judged by their bytes, never by name, with no way out of the folder", async () => {
  const send = (b: BlobPart, name: string, type = "image/png") => { const f = new FormData(); f.set("file", new File([b], name, { type })); return http("POST", "/api/files", f); };
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xff, 0xc0, 0, 17, 8, 0, 20, 0, 30, 3, 0, 0, 0]);
  const webp = Buffer.concat([Buffer.from("RIFF\0\0\0\0WEBPVP8X"), Buffer.from([10, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0, 19, 0, 0, 0, 0])]);
  for (const [b, name, ext, w, h] of [[PNG, "../../evil.html", "png", 2, 3], [jpg, "x.svg", "jpg", 30, 20], [webp, "x", "webp", 10, 20]] as const) {
    const r = await send(b, name, "text/html"); assert.equal(r.status, 201, r.text); assert.match(r.json.file, new RegExp(`^[\\w-]{36}\\.${ext}$`)); assert.deepEqual([r.json.width, r.json.height], [w, h]);
    assert.equal((await http("GET", `/api/files/${r.json.file}`)).headers.get("x-content-type-options"), "nosniff");
  }
  for (const b of ["<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>", "<html>", "", "GIF89a"]) assert.equal((await send(b, "x.png")).status, 422);
  assert.equal((await http("POST", "/api/files", "broken", { "content-type": "multipart/form-data; boundary=x" })).status, 400);
  assert.equal((await http("POST", "/api/files", { file: "x" })).status, 400);
  assert.equal((await send(new Uint8Array(26 * 1024 * 1024), "big.png")).status, 413);
  for (const p of ["../growth.db", "..%2Fgrowth.db", "%2e%2e%2fgrowth.db", "..%5cgrowth.db", "x.png%00.db", "%E0%A4%A.png", "growth.db"]) { const r = await http("GET", `/api/files/${p}`); assert.equal(r.status, 404, p); assert.ok(!r.text.includes("SQLite")); }
});

test("no key reached a log", () => { assert.ok(!logs.join("\n").includes(SECRET)); assert.deepEqual(logs, [], "and nothing broke in a way the server didn’t expect"); });
