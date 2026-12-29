// The shared pieces. Reach for these before writing a new one.
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Copy, Sparkles, X } from "lucide-react";
import { edits, typed } from "./api.ts";
import { EVIDENCE, SOURCES, type Source } from "../../shared/schema.ts";

type Kind = "main" | "plain" | "danger";
/** If onClick makes something and returns its promise, more clicks are ignored until it's done, so a double click makes one */
export function Button({ kind, sm, icon, className = "", children, onClick, ...p }: { kind?: Kind; sm?: boolean; /** Icon only: give aria-label */ icon?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const busy = useRef(false);
  const press = (e: MouseEvent<HTMLButtonElement>) => {
    if (busy.current) return e.preventDefault();
    const n = edits.n, r = onClick?.(e) as unknown;
    if (r instanceof Promise && n === edits.n) { busy.current = true; const free = () => { busy.current = false; }; r.then(free, free); }
  };
  return <button type="button" onClick={onClick && press} className={`btn ${kind === "main" ? "main-action" : kind ?? ""} ${sm ? "sm" : ""} ${icon ? "icon" : ""} ${className}`} title={icon ? p["aria-label"] : undefined} {...p}>{children}</button>;
}
export const Head = ({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) => (
  <header className="head"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{actions && <div className="row wrap">{actions}</div>}</header>
);
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

// ── Fields ──
export function Field({ label, hint, bad, children }: { label: string; hint?: ReactNode; bad?: boolean; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <em className={bad ? "bad" : ""}>{hint}</em>}</label>;
}
type TextProps = { label: string; value: string; onSave: (v: string) => unknown; multiline?: boolean; placeholder?: string; hint?: ReactNode; type?: string; /** Shows a count, red when over */ limit?: number;
  /** Names the field, like content/<id>/caption, so words that haven't saved survive a reload */ keep?: string; /** Nothing is left to save and the cursor is elsewhere */ onRest?: () => void };
// Words that haven't reached the server yet. `from` is every saved text they were written on top of
type Words = { text: string; from: string[]; tab: string; at: number };
const TAB = (() => { try { const k = "growth.tab", t = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2); sessionStorage.setItem(k, t); return t; } catch { return ""; } })();
const words = {
  get: (k: string): Words | null => { try { return JSON.parse(localStorage.getItem("growth.words." + k) ?? "null"); } catch { return null; } },
  set: (k: string, w: Words | null) => { try { if (w) localStorage.setItem("growth.words." + k, JSON.stringify(w)); else localStorage.removeItem("growth.words." + k); } catch {} },
};
export const hasWords = (keep?: string) => !!keep && !!words.get(keep);
const alike = (a: string, b: string) => a === b || a.trim() === b.trim();
/** Half a year typed into a date field reads as the year 20 or 202 */
const oddDay = (s: string) => !!s && (s < "1900" || s >= "2101" || s.length !== 10);
/**
 * Saves by itself when you leave it, or a moment after you stop typing. What you typed stays until the server has it:
 * through a failed save, a reload or a closed tab. If the text changed somewhere else meanwhile, it asks which to keep.
 */
export function TextField({ label, value, onSave, multiline, placeholder, hint, type = "text", limit, keep, onRest }: TextProps) {
  const id = useId(), input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const [first] = useState(() => { const w = keep ? words.get(keep) : null; if (w && alike(w.text, value)) { words.set(keep!, null); return null; } return w && (w.tab === TAB || Date.now() - w.at > 5000) ? w : null; });
  const [v, set] = useState(first?.text ?? value), [mode, setMode] = useState<"rest" | "typing" | "saving" | "lost" | "clash">(!first ? "rest" : first.from.some((x) => alike(x, value)) ? "typing" : "clash");
  const r = useRef({ v, mode, value, from: first?.from ?? [value], focus: false, onSave, onRest }).current;
  r.value = value; r.onSave = onSave; r.onRest = onRest;
  const to = (m: typeof mode) => { r.mode = m; setMode(m); }, show = (t: string) => { r.v = t; set(t); };
  const note = (t: string | null) => { if (keep) words.set(keep, t === null ? null : { text: t, from: r.from, tab: TAB, at: Date.now() }); };
  const rest = () => { if (!r.focus && r.mode === "rest") r.onRest?.(); };
  const send = () => {
    const text = r.v, had = r.from;
    r.from = [...had, text]; to("saving");
    const p = typed(() => r.onSave(text));
    // The page turned it down, or keeps it some other way
    if (!p) { r.from = [r.value]; note(null); to("rest"); return rest(); }
    note(text);
    p.then(() => {
      r.from = r.from.slice(Math.max(0, r.from.lastIndexOf(text)));
      if (r.v !== text) return note(r.v);
      note(null); to("rest"); rest();
    }, (e) => { r.from = had; note(r.v); if (e?.status === 409) to("clash"); else if (r.mode !== "typing") to("lost"); });
  };
  const flush = () => { if (r.mode === "typing" && !(type === "date" && oddDay(r.v))) send(); };
  useEffect(() => {
    if (r.mode === "saving") return;
    if (r.mode === "rest") { r.from = [value]; if (!r.focus || !alike(value, r.v)) show(value); return; }
    if (r.mode !== "typing" && alike(value, r.v)) { r.from = [value]; note(null); to("rest"); return rest(); }
    if (!r.from.some((x) => alike(x, value))) to("clash");
  }, [value]);
  useEffect(() => { if (mode !== "typing") return; const t = setTimeout(flush, 900); return () => clearTimeout(t); }, [v, mode]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") flush(); };
    addEventListener("pagehide", flush); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hide); flush(); };
  }, []);
  const blur = () => {
    r.focus = false;
    if (r.mode === "typing" && type === "date" && oddDay(r.v)) { show(r.value); note(null); to("rest"); toast("Use a year between 1900 and 2100"); }
    flush(); rest();
  };
  const choose = (mine: boolean) => { input.current?.focus(); r.from = [r.value]; if (mine) return send(); show(r.value); note(null); to("rest"); };
  const n = [...v].length, bad = !!limit && n > limit, under = limit ? `${n} of ${limit}${bad ? ", too long" : ""}` : hint;
  const p = { id, ref: input, className: "input", value: v, placeholder, "aria-describedby": under ? id + "h" : undefined, onFocus: () => { r.focus = true; }, onBlur: blur, onChange: (e: { target: { value: string } }) => { show(e.target.value); note(e.target.value); if (r.mode !== "clash") to("typing"); } };
  // One tree whatever happens, so the cursor stays where it is
  return <div className="field"><span><label htmlFor={id}>{label}</label></span>{multiline ? <textarea rows={2} {...p} /> : <input type={type} {...p} />}
    {under && <em id={id + "h"} className={bad ? "bad" : ""}>{under}</em>}
    {mode === "lost" && <em className="unsaved" role="status"><span>Not saved. Your words are still here.</span><Button sm onClick={() => { input.current?.focus(); send(); }}>Try again</Button></em>}
    {mode === "clash" && <em className="unsaved" role="status"><span>This was changed somewhere else. {value.trim() ? <>It now says “{value.length > 240 ? value.slice(0, 240) + "…" : value}”</> : "It’s now empty."}</span><Button sm onClick={() => choose(true)}>Keep mine</Button><Button sm onClick={() => choose(false)}>Use that one</Button></em>}
  </div>;
}
export function Select<T extends string>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; hideLabel?: boolean }) {
  const s = <select className="input" aria-label={hideLabel ? label : undefined} value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
  return hideLabel ? s : <Field label={label}>{s}</Field>;
}
export const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>;

// ── Labels that say how much to trust something ──
const TONE: Record<string, string> = { connected: "var(--green)", import: "var(--teal)", manual: "var(--blue)", estimate: "var(--amber)", example: "var(--magenta)", verified: "var(--green)", reported: "var(--blue)", hypothesis: "var(--amber)" };
export const SourceTag = ({ source }: { source: Source }) => <span className="chip" title={SOURCES[source].hint}><i className="dot" style={{ background: TONE[source] }} />{SOURCES[source].label}</span>;
export const EvidenceTag = ({ level }: { level: keyof typeof EVIDENCE }) => <span className="chip" title={{ verified: "Seen in the original source", reported: "Said by someone else, not checked by us", hypothesis: "Our own guess" }[level]}><i className="dot" style={{ background: TONE[level] }} />{EVIDENCE[level]}</span>;
const STATUS: Record<string, [string, string]> = { idea: ["Idea", "var(--quiet)"], draft: ["Draft", "var(--orange)"], approved: ["Approved", "var(--blue)"], published: ["Published", "var(--green)"], parked: ["Parked", "var(--outline)"], planned: ["Planned", "var(--blue)"], live: ["Live", "var(--green)"], done: ["Done", "var(--ink)"], backlog: ["Backlog", "var(--quiet)"], running: ["Running", "var(--green)"], stopped: ["Stopped", "var(--outline)"], option: ["Option", "var(--quiet)"], chosen: ["Chosen", "var(--blue)"], retired: ["Retired", "var(--outline)"] };
export const StatusTag = ({ status }: { status: string }) => <span className="chip"><i className="dot" style={{ background: STATUS[status]?.[1] }} />{STATUS[status]?.[0] ?? status}</span>;
export const statusLabel = (s: string) => STATUS[s]?.[0] ?? s;

// ── States ──
export const Eyes = () => <span className="eyes" aria-hidden><i /><i /></span>;
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="empty"><Eyes /><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
export const Bones = ({ n = 3, h = 96 }: { n?: number; h?: number }) => <div className="stack" role="status" aria-label="Loading">{Array.from({ length: n }, (_, i) => <div key={i} className="bone" style={{ height: h }} />)}</div>;
export const Problem = ({ children, retry }: { children: ReactNode; retry?: () => void }) => <div className="notice bad" role="alert"><AlertCircle /><div className="grow">{children}</div>{retry && <Button sm onClick={retry}>Try again</Button>}</div>;
/** What to show while AI is writing. Pass what useJob gave you */
export function Working({ job, label = "Writing", after = "It’ll be saved as a draft." }: { job: { running: boolean; since: number; error: string | null; stop: () => void; clear: () => void }; label?: string; after?: string }) {
  const [, tick] = useState(0), box = useRef<HTMLDivElement>(null), was = useRef(job.running), home = useRef<HTMLElement | null>(null);
  // Read before the change is drawn: is the cursor in here, on a button that's about to go?
  const held = !!box.current?.contains(document.activeElement);
  if (box.current) home.current = box.current.closest("dialog")?.querySelector<HTMLElement>(".sheet-head h2") ?? document.querySelector<HTMLElement>("main h1");
  useLayoutEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body, began = job.running && !was.current;
    was.current = job.running;
    if (!lost || !(held || began)) return;
    const to = box.current ?? home.current; if (to) { if (!to.hasAttribute("tabindex")) to.tabIndex = -1; to.focus({ preventScroll: true }); }
  });
  useEffect(() => { if (!job.running) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [job.running]);
  const halt = job.error === "Stopped.";
  if (!job.error && !job.running) return null;
  const s = Math.max(0, Math.round((Date.now() - job.since) / 1000));
  return <div ref={box} tabIndex={-1} style={{ outline: 0 }} className={`notice ${job.error ? (halt ? "" : "bad") : "working"}`} role={job.error && !halt ? "alert" : "status"}>
    {job.error ? <>{!halt && <AlertCircle />}<div className="grow">{halt ? "Stopped. Nothing was saved." : job.error}</div><button aria-label="Dismiss" onClick={job.clear}><X /></button></>
      : <><Eyes /><div className="grow"><b>{label}</b> <span className="soft num" aria-hidden>{s} seconds</span><div className="soft small">You can leave this page. {after}</div></div><Button sm kind="plain" onClick={job.stop}>Stop</Button></>}</div>;
}
export const AIButton = ({ children, ...p }: { sm?: boolean; kind?: Kind } & ButtonHTMLAttributes<HTMLButtonElement>) => <Button {...p}><Sparkles aria-hidden />{children}</Button>;

// ── Sheet ──
export function Sheet({ title, onClose, children, actions, foot, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode; foot?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useLayoutEffect(() => { const d = ref.current!, from = document.activeElement as HTMLElement | null; d.showModal(); document.documentElement.style.overflow = "hidden"; raise(); return () => { d.close(); raise(); document.documentElement.style.overflow = ""; from?.focus?.(); }; }, []);
  return <dialog ref={ref} className={`sheet ${wide ? "wide" : ""}`} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }} onMouseDown={(e) => { if (e.target === ref.current) { const r = ref.current.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose(); } }}>
    <div className="sheet-head"><h2 id={id} className="grow clip" tabIndex={-1} autoFocus style={{ outline: 0 }}>{title}</h2>{actions}<Button icon kind="plain" aria-label="Close" onClick={onClose}><X /></Button></div>
    <div className="sheet-body">{children}</div>{foot && <div className="sheet-foot">{foot}</div>}
  </dialog>;
}

// ── Toasts, in the top layer so a sheet can't cover them ──
type T = { id: number; text: string; act?: { label: string; do: () => void } };
let push: (t: Omit<T, "id">) => void = () => {}, box: HTMLElement | null = null;
/** Everything outside an open sheet can't be clicked, so the toasts move inside the top one */
const raise = () => { const home = [...document.querySelectorAll<HTMLElement>("dialog[open]")].at(-1) ?? document.body; if (box && box.parentElement !== home) home.append(box); try { box?.hidePopover(); } catch {} try { box?.showPopover(); } catch {} };
export const toast = (text: string, act?: T["act"]) => push({ text, act });
export function Toasts() {
  const [ts, set] = useState<T[]>([]), [el] = useState(() => { const e = document.createElement("div"); e.className = "toasts"; e.popover = "manual"; e.setAttribute("role", "status"); e.setAttribute("aria-live", "polite"); return e; });
  useEffect(() => { let n = 0; box = el; raise(); push = (t) => { const id = ++n; set((x) => [...x.slice(-2), { ...t, id }]); raise(); setTimeout(() => set((x) => x.filter((y) => y.id !== id)), t.act ? 8000 : 5000); }; return () => el.remove(); }, [el]);
  return createPortal(ts.map((t) => <div className="toast" key={t.id}>{t.text}{t.act && <button onClick={() => { t.act!.do(); set((x) => x.filter((y) => y.id !== t.id)); }}>{t.act.label}</button>}</div>), el);
}
export const copy = async (text: string, what = "Copied") => { try { await navigator.clipboard.writeText(text); toast(what); } catch { toast("Your browser blocked copying. Select the text and copy it by hand."); } };
export const CopyButton = ({ text, label = "Copy" }: { text: string; label?: string }) => <Button sm onClick={() => copy(text)}><Copy aria-hidden />{label}</Button>;

// ── Small markdown: paragraphs, lists, bold, italics, code, links. Builds elements, never HTML ──
export function Md({ children }: { children: string }) {
  const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|(?<![\p{L}\d])_[^_\s][^_]*_(?![\p{L}\d])|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s,)\]]+)/gu).map((p, i) => {
    if (/^\*\*.+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (/^\*.+\*$|^_.+_$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>;
    if (/^`.+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>;
    const l = /^\[(.+)\]\((.+)\)$/.exec(p), url = l?.[2] ?? (/^https?:/.test(p) ? p : null);
    // “https://[your-link]” is something to fill in, not an address
    return url && URL.canParse(url) ? <a key={i} href={url} target="_blank" rel="noreferrer">{l?.[1] ?? new URL(url).hostname.replace(/^www\./, "")}</a> : p;
  });
  return <div className="md">{children.trim().replace(/^(?!\s*(?:[-*]|\d+[.)]) )(.+)\n(?=\s*(?:[-*]|\d+[.)]) )/gm, "$1\n\n").split(/\n{2,}/).map((b, i) => {
    const lines = b.split("\n"), h = /^#{1,4} (.+)/.exec(b);
    if (h && lines.length === 1) return <h3 key={i}>{inline(h[1]!)}</h3>;
    if (lines.every((l) => /^\s*[-*] /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*] /, ""))}</li>)}</ul>;
    if (lines.every((l) => /^\s*\d+[.)] /.test(l))) return <ol key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*\d+[.)] /, ""))}</li>)}</ol>;
    return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
  })}</div>;
}

// ── Counter ──
export const PATTERNS = ["Waves", "Mosaic", "Clouds", "Eyes", "Puffs", "Circles", "Blooms", "Steps"] as const;
/** A Sinced counter. Use sparingly: it's the loudest thing on any page */
export function Counter({ n, label, pattern, dark }: { n: number | null; label: string; pattern: (typeof PATTERNS)[number]; dark?: boolean }) {
  return <div className={`counter ${n !== null && n > 99 ? "long" : ""}`} style={dark ? { color: "#2A1C57" } : undefined}><img src={`/patterns/${pattern}.svg`} alt="" />{n === null ? <strong>{label}</strong> : <><b>{n}</b><span>{label}</span></>}</div>;
}
