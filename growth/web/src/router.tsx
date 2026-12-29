import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
const subs = new Set<() => void>();
addEventListener("popstate", () => subs.forEach((f) => f()));
export const go = (to: string, replace = false) => { if (to === location.pathname + location.search) return; const page = to.split(/[/?]/)[1] !== location.pathname.split("/")[1]; history[replace ? "replaceState" : "pushState"](null, "", to); if (page) scrollTo(0, 0); subs.forEach((f) => f()); };
/** ["content", "c-guess"] and the ?query */
export function useRoute() {
  const url = useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => location.pathname + location.search);
  const [path = "/", query = ""] = url.split("?");
  return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(query) };
}
export function Link({ to, onClick, ...p }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={to} {...p} onClick={(e: MouseEvent<HTMLAnchorElement>) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(to); }} />;
}
