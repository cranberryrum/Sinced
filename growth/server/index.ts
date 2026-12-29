import { readdirSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { app } from "./app.ts";
import { config } from "./config.ts";
import { allRevisions, db, list } from "./db.ts";
import { stopAll } from "./ai/jobs.ts";
import { seed } from "./seed.ts";
import { aiStatus } from "./ai/provider.ts";

if (!list("content").length && !list("strategy").length) seed();
// Saving a card again makes a new picture. Pictures that nothing uses any more, not even an earlier version, go after 30 days
const files = resolve(config.dataDir, "files"), used = JSON.stringify([list("asset"), list("content"), allRevisions()]);
for (const f of readdirSync(files)) if (!used.includes(f) && Date.now() - statSync(resolve(files, f)).mtimeMs > 30 * 864e5) rmSync(resolve(files, f));
const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (i) => console.log(`\nSinced growth is at http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${i.port}\nAI: ${aiStatus().how}\n`));
server.on("error", (e: NodeJS.ErrnoException) => { console.error(e.code === "EADDRINUSE" ? `Port ${config.port} is taken. Set PORT in growth/.env.` : e); process.exit(1); });

let leaving = false;
async function leave() {
  if (leaving) return; leaving = true;
  server.close(); await stopAll();
  db.close(); process.exit(0);
}
process.on("SIGINT", leave); process.on("SIGTERM", leave);
