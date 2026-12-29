// Runs one prompt and gets JSON back in a known shape. Two ways in: the Claude
// API with a key, or the Claude CLI already signed in on this machine.
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config, redact } from "../config.ts";

export class AIError extends Error {}
export type Answer<T> = { data: T; provider: "api" | "cli"; model: string; cost: number | null };
const API_MODEL = "claude-opus-5-6";

let cli: string | null | undefined;
function cliVersion() {
  if (cli === undefined) {
    const r = spawnSync("claude", ["--version"], { encoding: "utf8", timeout: 8000 });
    cli = r.status === 0 ? r.stdout.trim() : null;
  }
  return cli;
}
export function aiStatus() {
  const api = !!config.anthropicKey, haveCli = !!cliVersion(), want = config.aiProvider;
  const provider = want === "off" ? null : want === "api" ? (api ? "api" : null) : want === "cli" ? (haveCli ? "cli" : null) : api ? "api" : haveCli ? "cli" : null;
  const how = provider === "api" ? "Claude API, billed to your key" : provider === "cli" ? "Claude CLI, using the login on this machine" : want === "off" ? "Turned off in .env" : "Install Claude Code and sign in, or set ANTHROPIC_API_KEY in growth/.env";
  return { ready: !!provider, provider, how, model: config.aiModel || (provider === "api" ? API_MODEL : "the CLI’s default") };
}

/** Structured output needs every object closed and every field required */
export function strictSchema(schema: z.ZodType): Record<string, unknown> {
  const drop = new Set(["$schema", "default", "minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minItems", "maxItems", "pattern", "format", "propertyNames"]);
  const walk = (v: unknown, isProps = false): unknown => {
    if (Array.isArray(v)) return v.map((x) => walk(x));
    if (!v || typeof v !== "object") return v;
    const o = Object.fromEntries(Object.entries(v).filter(([k]) => isProps || !drop.has(k)).map(([k, x]) => [k, walk(x, k === "properties" && !isProps)])) as Record<string, unknown>;
    if (!isProps && o.type === "object" && o.properties) { o.required = Object.keys(o.properties as object); o.additionalProperties = false; }
    return o;
  };
  return walk(z.toJSONSchema(schema, { io: "input" })) as Record<string, unknown>;
}

export async function ask<T>(o: { system: string; prompt: string; schema: z.ZodType<T>; signal?: AbortSignal }): Promise<Answer<T>> {
  const s = aiStatus();
  if (!s.provider) throw new AIError(`AI isn’t set up. ${s.how}.`);
  const raw = s.provider === "api" ? await viaApi(o) : await viaCli(o);
  const parsed = o.schema.safeParse(raw.data);
  if (!parsed.success) throw new AIError(`The answer came back in the wrong shape (${parsed.error.issues[0]?.path.join(".")}: ${parsed.error.issues[0]?.message}). Try again.`);
  return { ...raw, data: parsed.data };
}

async function viaApi(o: { system: string; prompt: string; schema: z.ZodType; signal?: AbortSignal }): Promise<Answer<unknown>> {
  const client = new Anthropic({ apiKey: config.anthropicKey, timeout: config.aiTimeout });
  const model = config.aiModel || API_MODEL;
  try {
    const m = await client.beta.messages.stream({
      model, max_tokens: 32000, system: o.system, messages: [{ role: "user", content: o.prompt }],
      // If a safety filter declines, the API retries on its own suggested model
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: strictSchema(o.schema) } },
    }, { signal: o.signal }).finalMessage();
    if (m.stop_reason === "refusal") throw new AIError("Claude declined this one. Reword the brief and try again.");
    if (m.stop_reason !== "end_turn") throw new AIError(`The answer stopped early (${m.stop_reason}). Try again, or ask for less at once.`);
    const text = m.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return { data: JSON.parse(text), provider: "api", model: m.model, cost: null };
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AIError("The Claude API key was refused. Check ANTHROPIC_API_KEY.");
    if (e instanceof Anthropic.RateLimitError) throw new AIError("Claude’s rate limit was hit. Wait a minute and try again.");
    if (e instanceof Anthropic.APIUserAbortError) throw new AIError("Stopped.");
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AIError("Claude took too long. Ask for less at once.");
    if (e instanceof Anthropic.APIConnectionError) throw new AIError("Couldn’t reach Claude. Check your connection.");
    if (e instanceof Anthropic.APIError) throw new AIError(`Claude returned an error (${e.status}).`);
    if (e instanceof SyntaxError) throw new AIError("The answer wasn’t valid. Try again.");
    throw e;
  }
}

function viaCli(o: { system: string; prompt: string; schema: z.ZodType; signal?: AbortSignal }): Promise<Answer<unknown>> {
  // No tools, no project settings, no MCP servers: it can only write an answer
  const args = ["-p", "--output-format", "json", "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence",
    "--system-prompt", o.system, "--json-schema", JSON.stringify(strictSchema(o.schema)), ...(config.aiModel ? ["--model", config.aiModel] : [])];
  // Other services' keys and the app password are none of its business
  const env = { ...process.env };
  for (const k of ["APP_PASSWORD", "OPENAI_API_KEY", "GEMINI_API_KEY", "POSTHOG_PERSONAL_API_KEY", "ASC_ISSUER_ID", "ASC_KEY_ID", "ASC_PRIVATE_KEY_PATH", "ASC_VENDOR_NUMBER"]) delete env[k];
  // Asked for the CLI by name: use its login, not a key that would be billed
  if (config.aiProvider === "cli") delete env.ANTHROPIC_API_KEY;
  return new Promise((done, fail) => {
    if (o.signal?.aborted) return fail(new AIError("Stopped."));
    const p = spawn("claude", args, { cwd: tmpdir(), stdio: ["pipe", "pipe", "pipe"], env });
    let out = "", err = "";
    // Answer at once; a CLI that ignores the polite signal is killed a moment later
    const quit = (why: string) => { fail(new AIError(why)); p.kill("SIGTERM"); setTimeout(() => p.kill("SIGKILL"), 3000).unref(); };
    const timer = setTimeout(() => quit("Claude took too long. Ask for less at once."), config.aiTimeout), stop = () => quit("Stopped.");
    o.signal?.addEventListener("abort", stop, { once: true });
    const tidyUp = () => { clearTimeout(timer); o.signal?.removeEventListener("abort", stop); };
    p.stdout.setEncoding("utf8").on("data", (d) => (out += d)); p.stderr.setEncoding("utf8").on("data", (d) => (err += d));
    p.on("error", () => { tidyUp(); fail(new AIError("Couldn’t start the Claude CLI.")); });
    p.stdin.on("error", () => {});
    p.on("close", (code) => {
      tidyUp();
      let r: Record<string, any> | null;
      try { r = JSON.parse(out); } catch { return fail(new AIError(`The Claude CLI failed (${code}). ${redact(err.split("\n")[0] ?? "").slice(0, 200)}`.trim())); }
      if (!r || r.is_error || !r.structured_output) return fail(new AIError(redact(String(r?.result || "Claude gave no answer. Try again.")).slice(0, 300)));
      done({ data: JSON.parse(JSON.stringify(r.structured_output).replaceAll(JOINER, "")), provider: "cli", model: Object.keys(r.modelUsage ?? {})[0] ?? "", cost: r.total_cost_usd ?? null });
    });
    // The CLI swaps "@/some/path" in a prompt for that file's contents, even with no tools. An invisible mark after
    // each @ stops it, so a review or a brief can't pull a private file into the prompt
    p.stdin.end(o.prompt.replaceAll("@", "@" + JOINER));
  });
}
const JOINER = "\u2060";
