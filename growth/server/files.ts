// Saving a card again makes a new picture. The ones nothing uses any more are moved aside, never deleted.
import { mkdirSync, readdirSync, renameSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.ts";
import { everything } from "./db.ts";

/** Only names this app gives its own pictures. Anything else in the folder is somebody's own and stays */
const OURS = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/;
/** Moves pictures over 30 days old that no record mentions, now or in an earlier version, deleted records included, to data/trash */
export function clearFiles(days = 30): number {
  const files = resolve(config.dataDir, "files"), trash = resolve(config.dataDir, "trash"); let moved = 0;
  try {
    const used = everything();
    for (const f of readdirSync(files, { withFileTypes: true })) {
      if (!f.isFile() || !OURS.test(f.name) || used.includes(f.name) || Date.now() - statSync(resolve(files, f.name)).mtimeMs < days * 864e5) continue;
      mkdirSync(trash, { recursive: true }); renameSync(resolve(files, f.name), resolve(trash, f.name)); moved++;
    }
  } catch (e) { console.error(`Couldn’t tidy the pictures: ${(e as Error).message}`); }
  return moved;
}
