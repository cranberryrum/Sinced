import { serve } from "@hono/node-server";
import { app } from "./app.ts";
import { config } from "./config.ts";
import { db, list } from "./db.ts";
import { recover, stopAll } from "./ai/jobs.ts";
import { clearFiles } from "./files.ts";
import { seed } from "./seed.ts";
import { aiStatus } from "./ai/provider.ts";

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (i) => {
  // Only now is it certain this is the one running copy, so only now may it change anything
  recover();
  const empty = !list("content").length && !list("strategy").length;
  if (empty) seed();
  else clearFiles();
  console.log(`\nSinced growth is at http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${i.port}\nAI: ${aiStatus().how}\n`);
});
server.on("error", (e: NodeJS.ErrnoException) => { console.error(e.code === "EADDRINUSE" ? `Port ${config.port} is taken. Set PORT in growth/.env.` : e); process.exit(1); });

let leaving = false;
async function leave() {
  if (leaving) return; leaving = true;
  server.close(); await stopAll();
  db.close(); process.exit(0);
}
process.on("SIGINT", leave); process.on("SIGTERM", leave);
