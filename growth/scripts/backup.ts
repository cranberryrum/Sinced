// A clean copy of the database, safe to make while the app is running.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../server/config.ts";
import { db } from "../server/db.ts";
const dir = resolve(config.dataDir, "backups"); mkdirSync(dir, { recursive: true });
const file = resolve(dir, `growth-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.db`);
db.prepare("VACUUM INTO ?").run(file);
console.log(`Saved ${file}. Pictures are in ${resolve(config.dataDir, "files")}.`);
