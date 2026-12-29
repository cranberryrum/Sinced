// One SQLite file. Things people edit are JSON records checked against
// shared/schema.ts on every write; numbers get a real table so they can be summed.
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { config } from "./config.ts";
import { TYPES, Metric, type MetricRow, type Rec, type TypeName, type MetricKey, type Source } from "../shared/schema.ts";

export const db = new DatabaseSync(process.env.DB_FILE || resolve(config.dataDir, "growth.db"));
db.exec(`
PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;
CREATE TABLE IF NOT EXISTS records (
  type TEXT NOT NULL, id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
CREATE INDEX IF NOT EXISTS records_type ON records(type, deleted_at);
CREATE TABLE IF NOT EXISTS revisions (n INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT NOT NULL, data TEXT NOT NULL, at TEXT NOT NULL, why TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS revisions_record ON revisions(record_id);
-- When each field last changed, so two tabs can't write over each other
CREATE TABLE IF NOT EXISTS touched (record_id TEXT NOT NULL, field TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (record_id, field)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS metrics (
  id TEXT PRIMARY KEY, on_day TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL, source TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', content_id TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX IF NOT EXISTS metrics_one ON metrics(on_day, key, source, content_id);
CREATE TABLE IF NOT EXISTS log (n INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, task TEXT NOT NULL, state TEXT NOT NULL, input TEXT NOT NULL, output TEXT, error TEXT, provider TEXT, model TEXT, cost REAL, started_at TEXT NOT NULL, ended_at TEXT);
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`);

const now = () => new Date().toISOString();
type Row = { type: TypeName; id: string; data: string; created_at: string; updated_at: string };
const open = <T extends TypeName>(r: Row) => ({ ...JSON.parse(r.data), id: r.id, created_at: r.created_at, updated_at: r.updated_at }) as Rec<T>;
const META = new Set(["id", "created_at", "updated_at"]);
const bare = (o: object) => Object.fromEntries(Object.entries(o).filter(([k]) => !META.has(k)));

export function list<T extends TypeName>(type: T): Rec<T>[] {
  return (db.prepare("SELECT * FROM records WHERE type = ? AND deleted_at IS NULL ORDER BY created_at, rowid").all(type) as Row[]).map((r) => open<T>(r));
}
export function get<T extends TypeName>(type: T, id: string): Rec<T> | null {
  const r = db.prepare("SELECT * FROM records WHERE type = ? AND id = ? AND deleted_at IS NULL").get(type, id) as Row | undefined;
  return r ? open<T>(r) : null;
}
export function create<T extends TypeName>(type: T, input: unknown, id: string = randomUUID()): Rec<T> {
  const data = TYPES[type].parse(input), at = now();
  db.prepare("INSERT INTO records (type, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(type, id, JSON.stringify(data), at, at);
  return get(type, id)!;
}
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const differ = (a: Record<string, unknown>, b: Record<string, unknown>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !equal(a[k], b[k]));
type Change<T extends TypeName> = { rec: Rec<T>; /** The version holding what was there before, or null */ rev: number | null; /** What really changed */ fields: string[] };
/**
 * Saves a change and keeps what was there before. Typing saves every second or so, so saves to the same
 * fields within ten minutes share one earlier version. A version with a reason is never folded into another.
 */
export function change<T extends TypeName>(type: T, id: string, patch: object, why = "", keep = true): Change<T> | null {
  const old = get(type, id);
  if (!old) return null;
  const data = TYPES[type].parse({ ...bare(old), ...bare(patch) }), before = TYPES[type].parse(bare(old)), fields = differ(before, data);
  if (!fields.length) return { rec: old, rev: null, fields };
  // Always later than the last save, even within one millisecond, so "changed since" can be trusted
  const at = new Date(Math.max(Date.now(), Date.parse(old.updated_at) + 1)).toISOString(), last = revisions(id, 1)[0];
  const same = !why && last && !last.why && Date.parse(at) - Date.parse(old.updated_at) < 10 * 60_000 && equal(differ(last.data, before).sort(), [...fields].sort());
  const rev = !keep ? null : same ? last.n : Number(db.prepare("INSERT INTO revisions (record_id, data, at, why) VALUES (?, ?, ?, ?)").run(id, JSON.stringify(before), old.updated_at, why).lastInsertRowid);
  db.prepare("UPDATE records SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(data), at, id);
  const touch = db.prepare("INSERT INTO touched (record_id, field, at) VALUES (?, ?, ?) ON CONFLICT(record_id, field) DO UPDATE SET at = excluded.at");
  for (const f of fields) touch.run(id, f, at);
  return { rec: get(type, id)!, rev, fields };
}
export const update = <T extends TypeName>(type: T, id: string, patch: object, why = ""): Rec<T> | null => change(type, id, patch, why)?.rec ?? null;
/** The fields in this patch that someone else changed after `since`, to something other than what the patch says */
export function clashes(type: TypeName, id: string, patch: Record<string, unknown>, since: string): string[] {
  const rec = get(type, id) as Record<string, unknown> | null;
  if (!rec) return [];
  const later = new Set((db.prepare("SELECT field FROM touched WHERE record_id = ? AND at > ?").all(id, since) as { field: string }[]).map((r) => r.field));
  // Compared the way it would be stored, so a page that leaves out a newer field with a usual value isn’t refused
  const shape = TYPES[type].shape as Record<string, { safeParse: (x: unknown) => { success: boolean; data?: unknown } }>, stored = (k: string) => { const r = shape[k]?.safeParse(patch[k]); return r?.success ? r.data : patch[k]; };
  return Object.keys(patch).filter((k) => later.has(k) && !equal(rec[k], stored(k)));
}
/** Takes back one change, field by field. A field that has changed again since is left as it is, and named in `left` */
export function undo<T extends TypeName>(type: T, id: string, n: number): { rec: Rec<T>; left: string[] } | null {
  const now = get(type, id) as Record<string, unknown> | null, all = revisions(id), i = all.findIndex((r) => r.n === n);
  if (!now || i < 0) return null;
  const before = all[i]!.data, wrote = i ? all[i - 1]!.data : now, fields = differ(before, bare(wrote)), back = fields.filter((k) => equal(now[k], wrote[k]));
  const left = fields.filter((k) => !back.includes(k) && !equal(now[k], before[k]));
  return { rec: update(type, id, Object.fromEntries(back.map((k) => [k, before[k]])), "Went back to an earlier version")!, left };
}
export const remove = (type: TypeName, id: string) => db.prepare("UPDATE records SET deleted_at = ? WHERE type = ? AND id = ? AND deleted_at IS NULL").run(now(), type, id).changes > 0;
/** App Store reviews already fetched, deleted ones included, so a sync never brings one back */
export const knownReviews = () => new Set((db.prepare("SELECT json_extract(data, '$.external_id') AS id FROM records WHERE type = 'review'").all() as { id: string }[]).map((r) => r.id));
export const undelete = (type: TypeName, id: string) => db.prepare("UPDATE records SET deleted_at = NULL WHERE type = ? AND id = ?").run(type, id).changes > 0;
export const revisions = (id: string, most = -1) =>
  (db.prepare("SELECT n, data, at, why FROM revisions WHERE record_id = ? ORDER BY n DESC LIMIT ?").all(id, most) as { n: number; data: string; at: string; why: string }[]).map((r) => ({ ...r, data: JSON.parse(r.data) }));
export const allRevisions = () => (db.prepare("SELECT record_id, data, at, why FROM revisions ORDER BY n").all() as { record_id: string; data: string; at: string; why: string }[]).map((r) => ({ ...r, data: JSON.parse(r.data) }));

/** Every picture name any record mentions or ever mentioned, deleted ones too: deleting can be undone */
export const everything = () => [...db.prepare("SELECT data FROM records").all(), ...db.prepare("SELECT data FROM revisions").all()].map((r) => (r as { data: string }).data).join("\n");

export function transaction<T>(work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try { const out = work(); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; }
}

const metricRow = (r: Record<string, unknown>) => ({ id: r.id, on: r.on_day, key: r.key, value: r.value, source: r.source, note: r.note, content_id: r.content_id || null }) as MetricRow;
export function putMetric(input: unknown): MetricRow {
  const m = Metric.parse(input);
  const r = db.prepare(`INSERT INTO metrics (id, on_day, key, value, source, note, content_id) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(on_day, key, source, content_id) DO UPDATE SET value = excluded.value, note = excluded.note RETURNING *`)
    .get(randomUUID(), m.on, m.key, m.value, m.source, m.note, m.content_id ?? "");
  return metricRow(r as Record<string, unknown>);
}
export function metrics(f: { from?: string; to?: string; key?: MetricKey; content_id?: string; source?: Source } = {}): MetricRow[] {
  const where: string[] = [], args: string[] = [];
  const add = (sql: string, v?: string) => { if (v !== undefined) { where.push(sql); args.push(v); } };
  add("on_day >= ?", f.from); add("on_day <= ?", f.to); add("key = ?", f.key); add("content_id = ?", f.content_id); add("source = ?", f.source);
  return (db.prepare(`SELECT * FROM metrics ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY on_day, key`).all(...args) as Record<string, unknown>[]).map(metricRow);
}
export const removeMetric = (id: string) => db.prepare("DELETE FROM metrics WHERE id = ?").run(id).changes > 0;

export const note = (what: string, detail = "") => void db.prepare("INSERT INTO log (at, what, detail) VALUES (?, ?, ?)").run(now(), what, detail);
export const logs = (n = 30) => db.prepare("SELECT * FROM log ORDER BY n DESC LIMIT ?").all(n) as { n: number; at: string; what: string; detail: string }[];
export const kv = {
  get: (k: string) => (db.prepare("SELECT v FROM kv WHERE k = ?").get(k) as { v: string } | undefined)?.v ?? null,
  set: (k: string, v: string) => void db.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, v),
};
