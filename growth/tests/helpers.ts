// Every test file runs in its own process with its own empty data folder, and never sees the owner's .env
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";

export const ROOT = resolve(import.meta.dirname, "..");
export const dir = mkdtempSync(join(tmpdir(), "growth-test-"));
const BLANK = ["HOST", "APP_PASSWORD", "AI_PROVIDER", "ANTHROPIC_API_KEY", "AI_MODEL", "AI_TIMEOUT_SECONDS", "OPENAI_API_KEY", "GEMINI_API_KEY", "IMAGE_PROVIDER", "IMAGE_MODEL", "POSTHOG_PERSONAL_API_KEY", "POSTHOG_PROJECT_ID", "POSTHOG_HOST", "ASC_ISSUER_ID", "ASC_KEY_ID", "ASC_PRIVATE_KEY_PATH", "ASC_VENDOR_NUMBER", "DB_FILE"];
for (const k of BLANK) process.env[k] = "";
process.env.DATA_DIR = join(dir, "data");

const kids: ChildProcess[] = [];
process.on("exit", () => { kids.forEach((k) => k.kill("SIGKILL")); rmSync(dir, { recursive: true, force: true }); });

export async function http(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const { app } = await import("../server/app.ts");
  const raw = typeof body === "string" || body instanceof FormData;
  const r = await app.request(`http://localhost${path}`, { method, headers: { host: "localhost:4180", ...(raw || body === undefined ? {} : { "content-type": "application/json" }), ...headers }, body: body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body) });
  const text = await r.text();
  let json: any; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json, text, headers: r.headers };
}

/** Puts a stand-in `claude` first on PATH. It logs what it was given and answers as `mode` says */
export function fakeClaude() {
  const bin = join(dir, "bin"), mode = join(dir, "mode.json"), log = join(dir, "claude.log");
  return import("node:fs").then(({ mkdirSync, readFileSync, existsSync }) => {
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "claude"), `#!${process.execPath}
const fs = require("fs");
if (process.argv.includes("--version")) { console.log("0.0.0 (fake)"); process.exit(0); }
let input = ""; process.stdin.on("data", (d) => input += d).on("end", () => {
  fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), input, env: process.env, cwd: process.cwd(), pid: process.pid }));
  const m = JSON.parse(fs.readFileSync(${JSON.stringify(mode)}, "utf8"));
  if (m.stubborn) process.on("SIGTERM", () => {});
  if (m.hang) return setInterval(() => {}, 1000);
  if (m.stderr) { console.error(m.stderr); process.exit(1); }
  if (m.raw !== undefined) return process.stdout.write(m.raw);
  const b = Buffer.from(JSON.stringify({ is_error: !!m.error, result: m.error ?? "", structured_output: m.data, modelUsage: { "fake-model": {} }, total_cost_usd: 0.01 }));
  // One byte at a time around the middle, so a curly apostrophe gets split between two chunks
  let i = 0; const next = () => { if (i >= b.length) return; const n = Math.max(1, Math.ceil(b.length / 40)); process.stdout.write(b.subarray(i, i + n), () => setImmediate(next)); i += n; }; next();
});
`, { mode: 0o755 });
    process.env.PATH = `${bin}:${process.env.PATH}`;
    return {
      set: (m: object) => writeFileSync(mode, JSON.stringify(m)),
      seen: () => JSON.parse(readFileSync(log, "utf8")) as { args: string[]; input: string; env: Record<string, string>; cwd: string; pid: number },
      started: async () => { for (let i = 0; i < 100 && !existsSync(log); i++) await sleep(50); },
      forget: () => rmSync(log, { force: true }),
    };
  });
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function finished(id: string) {
  for (let i = 0; i < 200; i++) { const { json } = await http("GET", `/api/jobs/${id}`); if (json.state !== "running") return json; await sleep(50); }
  throw new Error("job never finished");
}
export const freePort = () => new Promise<number>((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });

/** The real server, as its own process */
export async function serve(env: Record<string, string>) {
  const port = await freePort();
  const p = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/index.ts"], { cwd: ROOT, env: { ...process.env, PORT: String(port), ...env } });
  kids.push(p);
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  const exit = new Promise<number | null>((ok) => p.on("exit", ok));
  await Promise.race([exit, (async () => { while (!log.includes("is at http") && p.exitCode === null) await sleep(30); })()]);
  return { url: `http://127.0.0.1:${port}`, stop: (s: NodeJS.Signals = "SIGTERM") => { p.kill(s); return exit; }, exit, log: () => log, running: () => p.exitCode === null };
}
