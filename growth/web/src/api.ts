// Talks to the server and keeps one shared copy of each list, so a change made
// in one place shows everywhere at once.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Rec, TypeName } from "../../shared/schema.ts";
import { toast } from "./ui.tsx";

export class ApiError extends Error { status: number; constructor(m: string, status: number) { super(m); this.status = status; } }
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  const raw = body instanceof FormData || typeof body === "string";
  try { r = await fetch("/api" + path, { method, body: body === undefined ? undefined : raw ? (body as BodyInit) : JSON.stringify(body), headers: body === undefined || raw ? {} : { "content-type": "application/json" } }); }
  catch { throw new ApiError("Can’t reach the workspace. Is it still running?", 0); }
  const data = await r.json().catch(() => null);
  if (r.status === 401 && path !== "/login") dispatchEvent(new Event("signed-out"));
  if (!r.ok) throw new ApiError(data?.error ?? `Something went wrong (${r.status}).`, r.status);
  return data as T;
}
export const say = (e: unknown) => toast(e instanceof Error ? e.message : "Something went wrong.");

// ── Any GET, kept fresh ──
type Slot = { data?: unknown; error?: string; wait?: Promise<void> };
const slots = new Map<string, Slot>(), subs = new Map<string, Set<() => void>>();
const slot = (k: string) => { let s = slots.get(k); if (!s) slots.set(k, (s = {})); return s; };
const put = (k: string, s: Slot) => { slots.set(k, s); subs.get(k)?.forEach((f) => f()); };
export function refresh(path: string): Promise<void> {
  const old = slot(path);
  return (old.wait ??= api(path).then((data) => put(path, { data }), (e: Error) => put(path, { data: old.data, error: e.message })));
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
const patch = <T extends TypeName>(t: T, f: (xs: Rec<T>[]) => Rec<T>[]) => { const s = slot(key(t)); if (s.data) put(key(t), { data: f(s.data as Rec<T>[]) }); };
const ripple = () => refreshAll("/summary");
export async function add<T extends TypeName>(type: T, data: Partial<Rec<T>>): Promise<Rec<T>> {
  const r = await api<Rec<T>>(key(type), "POST", data); patch(type, (xs) => [...xs, r]); ripple(); return r;
}
/** When a failed save last put things back, so a field can keep what was typed */
export const rollback = { at: 0 };
/** Shows the change at once and puts it back if the server says no */
export async function edit<T extends TypeName>(type: T, id: string, data: Partial<Rec<T>>): Promise<Rec<T>> {
  let before: Rec<T> | undefined;
  patch(type, (xs) => xs.map((x) => (x.id === id ? ((before = x), { ...x, ...data }) : x)));
  try { const r = await api<Rec<T>>(`${key(type)}/${id}`, "PATCH", data); patch(type, (xs) => xs.map((x) => (x.id === id ? r : x))); ripple(); return r; }
  catch (e) { rollback.at = Date.now(); if (before) patch(type, (xs) => xs.map((x) => (x.id === id ? before! : x))); throw e; }
}
/** Deletes now, offers Undo. No “are you sure” */
export async function drop<T extends TypeName>(type: T, id: string, name = "Deleted") {
  try {
    await api(`${key(type)}/${id}`, "DELETE"); patch(type, (xs) => xs.filter((x) => x.id !== id)); ripple();
    toast(name, { label: "Undo", do: async () => { try { await api(`${key(type)}/${id}/undelete`, "POST"); await refresh(key(type)); ripple(); } catch (e) { say(e); } } });
  } catch (e) { say(e); }
}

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
  done.current = onDone;
  useEffect(() => {
    if (!state) return;
    let live = true, t = 0;
    const look = async () => {
      try {
        const j = await api<Job>(`/jobs/${state.id}`);
        if (!live) return;
        if (j.state === "running") { t = window.setTimeout(look, 1200); return; }
        keep(slotName, null); set(null);
        if (j.state === "failed") return setError(j.error);
        if (j.output?.type) await refresh(key(j.output.type));
        ripple(); done.current(j.output);
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) { keep(slotName, null); set(null); } else t = window.setTimeout(look, 4000);
      }
    };
    void look();
    return () => { live = false; clearTimeout(t); };
  }, [state?.id, slotName]);
  return {
    running: !!state, since: state?.since ?? 0, error, clear: () => setError(null),
    start: async (task: string, input: object) => { setError(null); try { const { job } = await api<{ job: string }>(`/ai/${task}`, "POST", input); keep(slotName, job); set({ id: job, since: Date.now() }); } catch (e) { setError((e as Error).message); } },
    stop: async () => { if (state) await api(`/jobs/${state.id}`, "DELETE").catch(() => {}); },
  };
}
