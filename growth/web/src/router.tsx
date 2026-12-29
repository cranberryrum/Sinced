import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
const subs = new Set<() => void>();
const here = () => location.pathname + location.search, page = (u: string) => u.split(/[/?]/)[1] ?? "", tell = () => subs.forEach((f) => f());
/** Set while the browser is stepping back, which takes a moment. Anything asked for meanwhile waits */
let stepping: (() => void)[] | null = null;
const arrived = () => { const q = stepping; stepping = null; tell(); q?.forEach((f) => f()); };
addEventListener("popstate", arrived);
/** Is this the way out of something open: /content/abc to /content, or ?new=1 to nothing? */
const closes = (to: string, from: string) => {
  const [a = "", q = ""] = to.split("?"), [b = "", p = ""] = from.split("?"), was = new URLSearchParams(p), will = new URLSearchParams(q);
  return page(to) === page(from) && (b.startsWith(a.replace(/\/$/, "") + "/") || (a === b && ["new", "add", "t"].some((k) => was.has(k) && !will.has(k))));
};
export const go = (to: string, replace = false) => {
  if (stepping) return void stepping.push(() => go(to, replace));
  const from = here(); if (to === from) return;
  // The addresses that led here, kept with each entry
  const trail: string[] = history.state?.trail ?? [];
  if (!replace && closes(to, from)) {
    // Closing steps back to where it was opened, so Back doesn't open it again. If it was the first page, it takes its place
    let i = trail.length - 1; while (i >= 0 && page(trail[i]!) === page(to) && trail[i] !== to) i--;
    if (trail[i] === to) { const mine: (() => void)[] = (stepping = []); history.go(i - trail.length); setTimeout(() => stepping === mine && arrived(), 600); return; }
    replace = true;
  }
  history[replace ? "replaceState" : "pushState"]({ trail: replace ? trail : [...trail.slice(-40), from] }, "", to);
  if (page(to) !== page(from)) scrollTo(0, 0);
  tell();
};
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
/** ["content", "c-guess"] and the ?query */
export function useRoute() {
  const url = useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => location.pathname + location.search);
  const [path = "/", query = ""] = url.split("?");
  return { parts: path.split("/").filter(Boolean).map(decode), query: new URLSearchParams(query) };
}
export function Link({ to, onClick, ...p }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={to} {...p} onClick={(e: MouseEvent<HTMLAnchorElement>) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(to); }} />;
}
