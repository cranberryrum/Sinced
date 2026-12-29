// One password for one person. Off on your own machine, required anywhere else.
import { createHmac, randomBytes, timingSafeEqual, createHash } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { config, isLocal } from "./config.ts";
import { kv } from "./db.ts";

if (!isLocal && config.password.length < 12) {
  console.error("\nTo run anywhere but this machine, set APP_PASSWORD (12 characters or more) in growth/.env.\n");
  process.exit(1);
}
const secret = kv.get("cookie_secret") ?? (() => { const s = randomBytes(32).toString("hex"); kv.set("cookie_secret", s); return s; })();
// Changing the password signs every device out
const mac = (exp: string) => createHmac("sha256", secret + config.password).update(exp).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
export const needsPassword = !!config.password;
const DAYS = 30;

export const signedIn = (cookie: string | undefined) => { const [exp, m] = (cookie ?? "").split("."); return !!exp && !!m && Number(exp) > Date.now() && same(m, mac(exp)); };
export const guard: MiddlewareHandler = async (c, next) => {
  // Without a password only this machine's own addresses may call, which also stops a website pointing its domain at us
  const host = (c.req.header("host") ?? "").replace(/:\d+$/, "");
  if (!needsPassword && !["127.0.0.1", "localhost", "[::1]"].includes(host)) return c.json({ error: "Not allowed from this address." }, 403);
  const origin = c.req.header("origin");
  if (origin && c.req.method !== "GET") { let ok = false; try { const o = new URL(origin); ok = o.host === new URL(`${o.protocol}//${c.req.header("host")}`).host; } catch {} if (!ok) return c.json({ error: "Not allowed from another site." }, 403); }
  // A form on another page can send text but never JSON. Pictures and pasted files are the two exceptions
  const type = c.req.header("content-type") ?? "", body = Number(c.req.header("content-length") ?? 0) > 0 || !!c.req.header("transfer-encoding") || !!type;
  if (c.req.method !== "GET" && body && !/^application\/json\b/i.test(type) && !["/api/files", "/api/metrics/preview"].includes(c.req.path)) return c.json({ error: "Send this as JSON." }, 415);
  if (needsPassword && !["/api/login", "/api/session"].includes(c.req.path) && !signedIn(getCookie(c, "growth"))) return c.json({ error: "Sign in first." }, 401);
  await next();
};
let misses = 0, wait = 0;
export function login(c: Parameters<MiddlewareHandler>[0], password: string) {
  if (Date.now() < wait) return c.json({ error: "Too many tries. Wait a minute." }, 429);
  if (!needsPassword || !same(password, config.password)) { if (++misses >= 5) { wait = Date.now() + 60_000; misses = 0; } return c.json({ error: "That’s not the password." }, 401); }
  misses = 0;
  const exp = String(Date.now() + DAYS * 864e5);
  setCookie(c, "growth", `${exp}.${mac(exp)}`, { httpOnly: true, sameSite: "Strict", secure: !isLocal, path: "/", maxAge: DAYS * 86400 });
  return c.json({ ok: true });
}
export const logout = (c: Parameters<MiddlewareHandler>[0]) => { deleteCookie(c, "growth", { path: "/" }); return c.json({ ok: true }); };
