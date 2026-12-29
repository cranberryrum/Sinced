// Talks to the server and keeps one shared copy of each list, so a change made
// in one place shows everywhere at once.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Rec, TypeName } from "../../shared/schema.ts";
import { toast } from "./ui.tsx";

export class ApiError extends Error { status: number; data: any; act?: { label: string; do: () => void }; constructor(m: string, status: number, data: any = null) { super(m); this.status = status; this.data = data; } }
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  const raw = body instanceof FormData || typeof body === "string", sent = body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body);
  // A save on its way out still arrives when the page is closed. Browsers allow that up to 64 KB
  const keepalive = (method === "PATCH" || method === "PUT") && typeof sent === "string" && sent.length < 20_000;
  try { r = await fetch("/api" + path, { method, body: sent, keepalive, headers: body === undefined || raw ? {} : { "content-type": "application/json" } }); }
  catch { throw new ApiError("Can’t reach the workspace. Is it still running?", 0); }
  const data = await r.json().catch(() => null);
  if (r.status === 401 && path !== "/login") dispatchEvent(new Event("signed-out"));
  if (!r.ok) throw new ApiError(data?.error ?? `Something went wrong (${r.status}).`, r.status, data);
  // Right password, but over plain http the browser throws the sign-in away and the page would ask again forever
  if (path === "/login" && !(await api<{ signed_in: boolean }>("/session")).signed_in) throw new ApiError("This address needs HTTPS. Over plain http, your browser won’t stay signed in.", 0);
  return data as T;
}
export const say = (e: unknown) => toast(e instanceof Error ? e.message : "Something went wrong.", e instanceof ApiError ? e.act : undefined);

// ── Any GET, kept fresh ──
type Slot = { data?: unknown; error?: string; wait?: Promise<void> };
const slots = new Map<string, Slot>(), subs = new Map<string, Set<() => void>>();
const slot = (k: string) => { let s = slots.get(k); if (!s) slots.set(k, (s = {})); return s; };
const put = (k: string, s: Slot) => { slots.set(k, s); subs.get(k)?.forEach((f) => f()); };
/** Goes up with every write, so an answer that was already on its way is known to be old */
let writes = 0;
export function refresh(path: string): Promise<void> {
  return (slot(path).wait ??= (async () => {
    for (let tries = 0; ; tries++) {
      const n = writes;
      try { const data = await api(path); if (n !== writes && tries < 5) continue; put(path, { data: settle(path, data) }); }
      catch (e) { put(path, { data: slot(path).data, error: (e as Error).message }); }
      return;
    }
  })());
}
/** Reload everything on screen whose path starts with this */
export const refreshAll = (prefix = "") => { for (const k of slots.keys()) if (k.startsWith(prefix)) { if (subs.get(k)?.size) void refresh(k); else slots.delete(k); } };
export function useGet<T>(path: string | null): { data: T | undefined; error?: string; loading: boolean; reload: () => void } {
  const k = path ?? "";
  const s = useSyncExternalStore(useCallback((f) => { let g = subs.get(k); if (!g) subs.set(k, (g = new Set())); g.add(f); return () => void g.delete(f); }, [k]), () => slot(k));
  useEffect(() => { if (path && slot(path).data === undefined && !slot(path).error) void refresh(path); }, [path]);
  return { data: s.data as T | undefined, error: s.error, loading: !!path && s.data === undefined && !s.error, reload: () => path && void refresh(path) };
}

// ── Records ──
const key = (t: TypeName) => `/r/${t}`;
export const useList = <T extends TypeName>(type: T) => useGet<Rec<T>[]>(key(type));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const patch = <T extends TypeName>(t: T, f: (xs: Rec<T>[]) => Rec<T>[]) => { const s = slot(key(t)); if (s.data) put(key(t), { ...s, data: f(s.data as Rec<T>[]) }); };
const ripple = () => refreshAll("/summary");
// What the server last said about each record, and the changes still on their way. What's on screen is the two together,
// so a slow answer can never put an older value back over a newer one
type Any = Record<string, unknown> & { id: string; updated_at: string };
const served = new Map<string, Any>(), pending = new Map<string, object[]>(), lines = new Map<string, Promise<unknown>>();
const view = (x: Any): Any => { const p = pending.get(x.id); return p?.length ? Object.assign({}, x, ...p) : x; };
const show = (t: TypeName, id: string) => { const x = served.get(id); if (x) patch(t, (xs) => xs.map((y) => (y.id === id ? (view(x) as never) : y))); };
const settle = (path: string, data: unknown) => {
  const old = slot(path).data;
  if (/^\/r\/\w+$/.test(path) && Array.isArray(data)) { data.forEach((x: Any) => served.set(x.id, x)); data = data.map(view); }
  return same(old, data) ? old : data;
};
const take = (t: TypeName, r: unknown) => { writes++; served.set((r as Any).id, r as Any); show(t, (r as Any).id); ripple(); };

export async function add<T extends TypeName>(type: T, data: Partial<Rec<T>>): Promise<Rec<T>> {
  const r = await api<Rec<T>>(key(type), "POST", data); writes++; served.set(r.id, r as unknown as Any); patch(type, (xs) => [...xs, r]); ripple(); return r;
}
/** How many edits have begun. A button that edits may be pressed again at once; one that makes something may not */
export const edits = { n: 0 };
const typing: { on: boolean; sent: Promise<unknown> | null } = { on: false, sent: null };
/** Runs a field's onSave. Gives back the save it started, which fails if the words didn't get there, or null if there was none */
export function typed(save: () => unknown): Promise<unknown> | null {
  typing.on = true; typing.sent = null;
  try { const r = save(); return typing.sent ?? (r instanceof Promise ? r : null); } finally { typing.on = false; }
}
/** Two people added to, changed or took from the same list. Both changes, if they can be told apart, or null */
function merge(base: unknown, mine: unknown, theirs: unknown): unknown[] | null {
  if (!Array.isArray(base) || !Array.isArray(mine) || !Array.isArray(theirs)) return null;
  const out = [...theirs], find = (x: unknown, near: number) => (same(out[near], x) ? near : out.findIndex((y) => same(y, x)));
  if (mine.length === base.length) {
    const spots = base.flatMap((x, i) => (same(x, mine[i]) ? [] : [[find(x, i), mine[i]] as const]));
    if (spots.some(([i]) => i < 0) || new Set(spots.map(([i]) => i)).size < spots.length) return null;
    for (const [i, x] of spots) out[i] = x;
    return out;
  }
  if (mine.length > base.length) return base.every((x, i) => same(x, mine[i])) ? [...out, ...mine.slice(base.length)] : null;
  let j = 0; const gone = base.filter((x) => (same(x, mine[j]) ? (j++, false) : true));
  if (j < mine.length) return null;
  for (const x of gone) { const i = find(x, base.indexOf(x)); if (i < 0) return null; out.splice(i, 1); }
  return out;
}
/**
 * Shows the change at once and puts it back if the server says no. Changes to one record go one after another.
 * A list, or anything typed (`ask`), is never written over something newer from another tab: it's merged if it
 * can be, and otherwise this fails with status 409 and the newer version is on screen.
 */
export function edit<T extends TypeName>(type: T, id: string, data: Partial<Rec<T>>, o: { ask?: boolean } = {}): Promise<Rec<T>> {
  edits.n++;
  const list = Object.values(data).some(Array.isArray), byHand = typing.on, p = save(type, id, data, o.ask || byHand || list);
  if (byHand) typing.sent = p;
  return p.catch((e) => { if (e instanceof ApiError && e.status === 409 && list && !byHand) e.act = { label: "Use mine instead", do: () => void edit(type, id, data).catch(say) }; throw e; });
}
async function save<T extends TypeName>(type: T, id: string, data: Partial<Rec<T>>, ask: boolean): Promise<Rec<T>> {
  const fields = Object.keys(data), known = served.get(id), seen: Record<string, unknown> | null = known ? { ...view(known) } : null;
  let now: Record<string, unknown> = data;
  const mine = pending.get(id) ?? []; pending.set(id, mine); mine.push(now); show(type, id);
  const off = () => { const i = mine.indexOf(now); if (i >= 0) mine.splice(i, 1); };
  const send = async () => {
    let last = served.get(id), at = !ask || !seen ? undefined : last && fields.every((k) => same(last![k], seen[k])) ? last.updated_at : known!.updated_at;
    for (let tries = 0; ; tries++) {
      try { return await api<Rec<T>>(`${key(type)}/${id}`, "PATCH", at ? { ...now, if_updated_at: at } : now); }
      catch (e) {
        if (!(e instanceof ApiError) || e.status !== 409 || !e.data?.record) throw e;
        const theirs = e.data.record as Any, both: Record<string, unknown> = { ...now };
        const ok = tries < 3 && (e.data.fields as string[]).every((k) => { const m = merge(seen![k], now[k], theirs[k]); if (m) { both[k] = m; seen![k] = theirs[k]; } return m; });
        off(); if (ok) { now = both; mine.push(now); }
        take(type, theirs); at = theirs.updated_at;
        if (!ok) throw e;
      }
    }
  };
  const turn = (lines.get(id) ?? Promise.resolve()).then(send);
  lines.set(id, turn.catch(() => {}));
  try { const r = await turn; off(); take(type, r); return r; }
  catch (e) { off(); show(type, id); throw e; }
}
/** What a finished rewrite says about itself. `rev` holds the text from before; null means nothing changed */
export type Rewrite = { changed?: string; rev?: number | null; fields?: string[] };
const list = new Intl.ListFormat("en-GB");
/** Puts back only what the AI wrote, and only where it's still what the AI wrote. Fails if the server can't be reached */
export async function undoRewrite(type: TypeName, id: string, output: Rewrite): Promise<void> {
  if (output.rev == null) return toast("Nothing was changed, so there’s nothing to undo.");
  await lines.get(id);
  const { record, left } = await api<{ record: Any; left: string[] }>(`${key(type)}/${id}/undo/${output.rev}`, "POST");
  take(type, record); refreshAll(`${key(type)}/${id}/`);
  const names = list.format(left.map((k) => (k === "cta" ? "call to action" : k.replaceAll("_", " "))));
  toast(left.length ? `Back to your version, except what you’ve changed since: ${names}` : "Back to your version");
}
/** Deletes now, offers Undo. No “are you sure” */
export async function drop<T extends TypeName>(type: T, id: string, name = "Deleted") {
  try {
    await api(`${key(type)}/${id}`, "DELETE"); writes++; patch(type, (xs) => xs.filter((x) => x.id !== id)); ripple();
    toast(name, { label: "Undo", do: async () => { try { await api(`${key(type)}/${id}/undelete`, "POST"); writes++; await refresh(key(type)); ripple(); } catch (e) { say(e); } } });
  } catch (e) { say(e); }
}

// Another tab, or the AI, may have changed things while this one was out of sight
let looked = 0;
const look = () => { if (document.visibilityState !== "visible" || Date.now() - looked < 1000) return; looked = Date.now(); refreshAll("/r/"); refreshAll("/metrics"); ripple(); };
document.addEventListener("visibilitychange", look); addEventListener("focus", look);

// ── AI jobs: survive leaving the page ──
export type Job = { id: string; task: string; state: "running" | "done" | "failed"; output: any; error: string | null; provider: string | null; model: string | null };
const JOBS = "growth.jobs";
const saved = (): Record<string, { id: string; at: number }> => { try { return JSON.parse(localStorage.getItem(JOBS) ?? "{}"); } catch { return {}; } };
const keep = (k: string, id: string | null) => { const j = saved(); if (id) j[k] = { id, at: Date.now() }; else delete j[k]; try { localStorage.setItem(JOBS, JSON.stringify(j)); } catch {} };
/**
 * Runs one AI task. `slotName` names the place on screen, so coming back finds
 * the same job still going. onDone gets the job's output: {type, ids, changed?}.
 */
export function useJob(slotName: string, onDone: (output: any) => void) {
  const [state, set] = useState<{ id: string; since: number } | null>(() => { const j = saved()[slotName]; return j ? { id: j.id, since: j.at } : null; });
  const [error, setError] = useState<string | null>(null), done = useRef(onDone);
  const [asked, setAsked] = useState(0), busy = useRef(!!state);
  done.current = onDone;
  useEffect(() => {
    if (!state) return;
    let live = true, t = 0;
    const look = async () => {
      try {
        const j = await api<Job>(`/jobs/${state.id}`);
        if (!live) return;
        if (j.state === "running") { t = window.setTimeout(look, 1200); return; }
        keep(slotName, null); set(null); busy.current = false; writes++;
        if (j.state === "failed") return setError(j.error);
        if (j.output?.type) await refresh(key(j.output.type));
        ripple(); done.current(j.output);
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) { keep(slotName, null); set(null); busy.current = false; } else t = window.setTimeout(look, 4000);
      }
    };
    void look();
    return () => { live = false; clearTimeout(t); };
  }, [state?.id, slotName]);
  return {
    running: !!state || asked > 0, since: state?.since ?? asked, error, clear: () => setError(null),
    /** True once it's under way. False if it didn't start, or one is already going: put typed words back */
    start: async (task: string, input: object): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true; setError(null); setAsked(Date.now());
      try { const { job } = await api<{ job: string }>(`/ai/${task}`, "POST", input); keep(slotName, job); set({ id: job, since: Date.now() }); return true; }
      catch (e) { busy.current = false; setError((e as Error).message); return false; }
      finally { setAsked(0); }
    },
    stop: async () => { if (state) await api(`/jobs/${state.id}`, "DELETE").catch(() => {}); },
  };
}
