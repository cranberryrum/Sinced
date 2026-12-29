import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (existsSync(resolve(ROOT, ".env"))) process.loadEnvFile(resolve(ROOT, ".env"));

const env = (name: string) => process.env[name]?.trim() || "";
const oneOf = <T extends string>(name: string, known: readonly T[], otherwise: T | "" = "") => {
  const v = env(name) as T;
  if (v && !known.includes(v)) { console.error(`\n${name} is “${v}” in growth/.env. It can be ${known.join(", ")}, with nothing after it on the line.\n`); process.exit(1); }
  return v || otherwise;
};
export const config = {
  port: Number(env("PORT") || 4180),
  host: env("HOST") || "127.0.0.1",
  password: env("APP_PASSWORD"),
  dataDir: resolve(ROOT, env("DATA_DIR") || "data"),
  /** auto picks an API key if there is one, then the Claude CLI */
  aiProvider: oneOf("AI_PROVIDER", ["auto", "api", "cli", "off"], "auto") as "auto" | "api" | "cli" | "off",
  anthropicKey: env("ANTHROPIC_API_KEY"),
  aiModel: env("AI_MODEL"),
  aiTimeout: Number(env("AI_TIMEOUT_SECONDS") || 300) * 1000,
  imageProvider: oneOf("IMAGE_PROVIDER", ["openai", "gemini"]) as string || (env("OPENAI_API_KEY") ? "openai" : env("GEMINI_API_KEY") ? "gemini" : ""),
  imageModel: env("IMAGE_MODEL"),
  openaiKey: env("OPENAI_API_KEY"),
  geminiKey: env("GEMINI_API_KEY"),
  posthog: { host: env("POSTHOG_HOST") || "https://us.posthog.com", project: env("POSTHOG_PROJECT_ID") || "792146", key: env("POSTHOG_PERSONAL_API_KEY") },
  asc: { issuer: env("ASC_ISSUER_ID"), keyId: env("ASC_KEY_ID"), keyPath: env("ASC_PRIVATE_KEY_PATH"), vendor: env("ASC_VENDOR_NUMBER"), appId: "6799975298" },
};
/** Every secret this process holds, taken out of anything shown or logged */
const secrets = () => [config.password, config.anthropicKey, config.openaiKey, config.geminiKey, config.posthog.key].filter((s) => s.length > 5);
export const redact = (s: string) => secrets().reduce((t, k) => t.replaceAll(k, "[hidden]"), s);
export const isLocal = ["127.0.0.1", "localhost", "::1"].includes(config.host);
mkdirSync(resolve(config.dataDir, "files"), { recursive: true });
