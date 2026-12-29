// Puts the researched starting point into an empty database. Safe to run again:
// each item has a fixed id, and anything already there, changed or deleted, is left alone.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT } from "./config.ts";
import { create, db, kv, note, putMetric, transaction } from "./db.ts";
import { TYPES, type TypeName } from "../shared/schema.ts";

export function seed(dir = resolve(ROOT, "seed")) {
  let made = 0;
  transaction(() => {
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "metrics.json").sort()) {
      // content-1.json and content-2.json both hold content
      const type = f.replace(/(-.*)?\.json$/, "") as TypeName;
      if (!Object.hasOwn(TYPES, type)) throw new Error(`seed/${f} isn't a known type`);
      for (const { id, ...r } of JSON.parse(readFileSync(resolve(dir, f), "utf8"))) {
        if (!id) throw new Error(`seed/${f}: an item has no id`);
        if (db.prepare("SELECT 1 FROM records WHERE id = ?").get(id)) continue;
        try { create(type, "origin" in TYPES[type].shape ? { origin: "seed", ...r } : r, id); made++; } catch (e) { throw new Error(`seed/${f}, ${id}: ${(e as Error).message}`); }
      }
    }
    const m = resolve(dir, "metrics.json");
    // Deleted numbers leave no trace in their table, so what was ever added is remembered here
    const done = new Set<string>(JSON.parse(kv.get("seeded_metrics") ?? "[]"));
    if (existsSync(m)) for (const row of JSON.parse(readFileSync(m, "utf8"))) {
      const k = `${row.on}|${row.key}|${row.source}`;
      if (!done.has(k) && !db.prepare("SELECT 1 FROM metrics WHERE on_day = ? AND key = ? AND source = ? AND content_id = ''").get(row.on, row.key, row.source)) { putMetric(row); made++; }
      done.add(k);
    }
    kv.set("seeded_metrics", JSON.stringify([...done]));
  });
  if (made) note("Added the starting plan", `${made} items`);
  return made;
}
if (process.argv[1]?.endsWith("seed.ts")) console.log(`Added ${seed()} items.`);
