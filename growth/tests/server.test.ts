import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { dir, fakeClaude, http, ROOT, serve, sleep } from "./helpers.ts";
const claude = await fakeClaude();
const PASSWORD = "a long enough password";
const from = (url: string, method: string, path: string, headers: Record<string, string>, body?: string) => new Promise<number>((ok, no) => { const u = new URL(url); request({ host: u.hostname, port: u.port, method, path, headers }, (r) => { r.resume(); ok(r.statusCode!); }).on("error", no).end(body); });

test("refuses to start on a public address without a long password", async () => {
  for (const env of [{ APP_PASSWORD: "" }, { APP_PASSWORD: "short" }]) {
    const s = await serve({ HOST: "0.0.0.0", DATA_DIR: join(dir, "p"), ...env });
    assert.equal(await s.exit, 1); assert.match(s.log(), /APP_PASSWORD \(12/); assert.ok(!s.log().includes("is at http"));
  }
});

test("on this machine: other sites and rebound domains are turned away", async () => {
  const put = (h: Record<string, string>) => http("PUT", "/api/note", { text: "x" }, h);
  assert.equal((await put({ origin: "http://localhost:4181" })).status, 200);
  for (const origin of ["https://evil.com", "null", "http://localhost.evil.com"]) assert.equal((await put({ origin })).status, 403, origin);
  for (const host of ["evil.com", "evil.com:4180", "127.0.0.1.evil.com", ""]) assert.equal((await http("GET", "/api/export", undefined, { host })).status, 403, host);
  assert.equal((await http("GET", "/api/session")).json.needs_password, false);
});

test("with a password: everything closed, sign in, stay in, sign out, slow down guessing", async () => {
  const s = await serve({ HOST: "0.0.0.0", APP_PASSWORD: PASSWORD, DATA_DIR: join(dir, "locked") });
  const call = (method: string, path: string, o: { cookie?: string; origin?: string; body?: object } = {}) => fetch(s.url + path, { method, headers: { ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.origin ? { origin: o.origin } : {}), "content-type": "application/json" }, body: o.body ? JSON.stringify(o.body) : undefined });
  const { app } = await import("../server/app.ts");
  const open = ["/api/login", "/api/session"], routes = app.routes.filter((r) => r.path.startsWith("/api/") && !r.path.includes("*") && !open.includes(r.path));
  assert.ok(routes.length > 25);
  for (const r of routes) assert.equal((await call(r.method, r.path.replace(/:\w+/g, "content"))).status, 401, `${r.method} ${r.path}`);
  for (const p of ["/api/r/content/", "/api//export", "/api/nothing", "/api/login/../export", "/api/%65xport"]) { const r = await call("GET", p); assert.ok(r.status === 401 || !(await r.text()).includes("records"), p); }
  assert.deepEqual(await (await call("GET", "/api/session")).json(), { needs_password: true, signed_in: false });

  const login = (password: string) => call("POST", "/api/login", { body: { password } });
  assert.equal((await login("wrong")).status, 401);
  const ok = await login(PASSWORD), set = ok.headers.get("set-cookie")!, cookie = set.split(";")[0]!;
  assert.equal(ok.status, 200); for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=2592000"]) assert.ok(set.includes(flag), flag);
  assert.equal((await call("GET", "/api/export", { cookie })).status, 200);
  const [name, value] = cookie.split("=") as [string, string], [exp, mac] = value.split(".") as [string, string];
  for (const forged of [`${Number(exp) + 1}.${mac}`, `${exp}.${"0".repeat(64)}`, exp, `1.${mac}`, "."]) assert.equal((await call("GET", "/api/export", { cookie: `${name}=${forged}` })).status, 401);
  assert.equal((await call("PUT", "/api/note", { cookie, origin: "https://evil.com", body: { text: "x" } })).status, 403);
  assert.equal(await from(s.url, "PUT", "/api/note", { host: "growth.example.com", origin: "https://growth.example.com", cookie, "content-type": "application/json" }, '{"text":"x"}'), 200, "behind a real domain");
  assert.match((await call("POST", "/api/logout", { cookie })).headers.get("set-cookie")!, /growth=;.*Max-Age=0/);

  for (let i = 0; i < 5; i++) await login("wrong");
  assert.equal((await login("wrong")).status, 429); assert.equal((await login(PASSWORD)).status, 429);
  assert.equal(await s.stop(), 0); assert.ok(!s.log().includes(PASSWORD));

  // A new password signs old devices out
  const again = await serve({ HOST: "0.0.0.0", APP_PASSWORD: PASSWORD + "!", DATA_DIR: join(dir, "locked") });
  assert.equal((await fetch(again.url + "/api/export", { headers: { cookie } })).status, 401); await again.stop();
});

const api = async (s: { url: string }, method: string, path: string, body?: object) => (await fetch(s.url + path, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) })).json() as Promise<any>;
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("closing stops the writing, and a crash mid-write is explained on the next start", async () => {
  for (const signal of ["SIGTERM", "SIGKILL"] as const) {
    const env = { DATA_DIR: join(dir, signal) }; claude.set({ hang: true }); claude.forget();
    const s = await serve(env), { job } = await api(s, "POST", "/api/ai/content", { platform: "reel" });
    await claude.started(); const { pid } = claude.seen(), at = Date.now();
    const code = await s.stop(signal); if (signal === "SIGTERM") { assert.equal(code, 0); assert.ok(Date.now() - at < 3000); await sleep(200); assert.ok(!alive(pid)); } else if (alive(pid)) process.kill(pid);
    const next = await serve(env), j = await api(next, "GET", `/api/jobs/${job}`);
    assert.equal(j.state, "failed"); assert.match(j.error, /restarted/); assert.ok(j.ended_at); await next.stop();
  }
});

test("a backup taken while running opens as a working copy", async () => {
  const env = { DATA_DIR: join(dir, "live") }, s = await serve(env);
  const c = await api(s, "POST", "/api/r/content", { title: "Keep me", platform: "post", territory: "odd" });
  await api(s, "POST", "/api/metrics", [{ on: "2026-12-01", key: "likes", value: 7, source: "manual" }]);
  execFileSync("npm", ["run", "-s", "backup"], { cwd: ROOT, env: { ...process.env, ...env } });
  await api(s, "PATCH", `/api/r/content/${c.id}`, { title: "Changed later" });
  const [file] = readdirSync(join(dir, "live/backups")); mkdirSync(join(dir, "restored"));
  copyFileSync(join(dir, "live/backups", file!), join(dir, "restored/growth.db"));
  const r = await serve({ DATA_DIR: join(dir, "restored") }), was = await api(r, "GET", "/api/export"), now = await api(s, "GET", "/api/export");
  assert.equal(was.records.content.find((x: any) => x.id === c.id).title, "Keep me");
  assert.deepEqual(was.metrics, now.metrics); for (const t of Object.keys(now.records)) assert.equal(was.records[t].length, now.records[t].length);
  await r.stop(); await s.stop();
});

test("a taken port says so", async () => {
  const s = await serve({ DATA_DIR: join(dir, "one") }), t = await serve({ DATA_DIR: join(dir, "two"), PORT: new URL(s.url).port });
  assert.equal(await t.exit, 1); assert.match(t.log(), /is taken/); await s.stop();
});
