import { lazy, StrictMode, Suspense, useEffect, useState, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BarChart3, CalendarDays, Clapperboard, FlaskConical, Image, LayoutGrid, Lightbulb, Megaphone, MessageCircle, MoreHorizontal, PenLine, Search, Settings, type LucideIcon } from "lucide-react";
import "./styles.css";
import { api, say, useGet } from "./api.ts";
import { useWeekly } from "./weekly.tsx";
import { Link, useRoute } from "./router.tsx";
import { Bones, Button, Field, Problem, Sheet, Toasts } from "./ui.tsx";

const PAGES: { path: string; name: string; icon: LucideIcon; group: string; view: ReturnType<typeof lazy> }[] = [
  { path: "", name: "Today", icon: LayoutGrid, group: "", view: lazy(() => import("./modules/today.tsx")) },
  { path: "advisor", name: "Advisor", icon: MessageCircle, group: "", view: lazy(() => import("./modules/advisor.tsx")) },
  { path: "content", name: "Content", icon: PenLine, group: "Make", view: lazy(() => import("./modules/content.tsx")) },
  { path: "calendar", name: "Calendar", icon: CalendarDays, group: "Make", view: lazy(() => import("./modules/calendar.tsx")) },
  { path: "videos", name: "Videos", icon: Clapperboard, group: "Make", view: lazy(() => import("./modules/videos.tsx")) },
  { path: "assets", name: "Pictures", icon: Image, group: "Make", view: lazy(() => import("./modules/assets.tsx")) },
  { path: "strategy", name: "Strategy", icon: Lightbulb, group: "Plan", view: lazy(() => import("./modules/strategy.tsx")) },
  { path: "campaigns", name: "Campaigns", icon: Megaphone, group: "Plan", view: lazy(() => import("./modules/campaigns.tsx")) },
  { path: "experiments", name: "Experiments", icon: FlaskConical, group: "Learn", view: lazy(() => import("./modules/experiments.tsx")) },
  { path: "numbers", name: "Numbers", icon: BarChart3, group: "Learn", view: lazy(() => import("./modules/numbers.tsx")) },
  { path: "store", name: "App Store", icon: Search, group: "Learn", view: lazy(() => import("./modules/store.tsx")) },
  { path: "settings", name: "Connections", icon: Settings, group: " ", view: lazy(() => import("./modules/settings.tsx")) },
];
// A page's code is fetched the first time it's opened, which fails when the workspace isn't running
const AWAY = /import(ing|ed)? |dynamically|module script|preload/i;
class Catch extends Component<{ children: ReactNode; at: string }, { bad: "" | "away" | "broke"; at: string }> {
  state = { bad: "" as const, at: this.props.at } as { bad: "" | "away" | "broke"; at: string };
  static getDerivedStateFromError(e: unknown) { return { bad: AWAY.test(String((e as Error)?.message)) ? "away" : "broke" }; }
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) { return p.at !== s.at ? { bad: "", at: p.at } : null; }
  render() {
    if (this.state.bad === "away") return <Problem retry={() => void api("/session").then(() => location.reload(), say)}>Can’t reach the workspace, so this page couldn’t open. Is it still running?</Problem>;
    return this.state.bad ? <Problem retry={() => location.reload()}>This page broke. Your work is saved. Reload to carry on.</Problem> : this.props.children;
  }
}
function Login({ done }: { done: () => void }) {
  const [p, set] = useState(""), [err, setErr] = useState<string>();
  return <main style={{ display: "grid", placeItems: "center", minHeight: "100dvh", padding: 24 }}><form className="card stack" style={{ width: "min(360px, 100%)" }} onSubmit={async (e) => { e.preventDefault(); try { await api("/login", "POST", { password: p }); done(); } catch (x) { setErr((x as Error).message); } }}>
    <img src="/icon.jpg" alt="" width={56} height={56} style={{ borderRadius: 14 }} /><h2>Sinced growth</h2>
    <Field label="Password" hint={err} bad><input className="input" type="password" autoComplete="current-password" autoFocus value={p} onChange={(e) => set(e.target.value)} /></Field><Button kind="main" type="submit" disabled={!p}>Sign in</Button></form></main>;
}
/** Only once signed in: it asks the server for things a stranger can't have */
const Routine = () => { useWeekly(); return null; };
function App() {
  const s = useGet<{ needs_password: boolean; signed_in: boolean }>("/session"), { parts } = useRoute(), [more, setMore] = useState(false);
  const here = parts[0] ?? "", page = PAGES.find((p) => p.path === here);
  useEffect(() => { addEventListener("signed-out", s.reload); return () => removeEventListener("signed-out", s.reload); });
  useEffect(() => { document.title = page && page.path ? `${page.name} · Sinced growth` : "Sinced growth"; setMore(false); }, [here]);
  if (s.error) return <main className="main"><Problem retry={s.reload}>{s.error}</Problem></main>;
  if (!s.data) return null;
  if (!s.data.signed_in) return <Login done={() => location.reload()} />;
  const link = (p: (typeof PAGES)[number], cls = "nav") => <Link key={p.path} to={"/" + p.path} className={cls} aria-current={p.path === here ? "page" : undefined}><p.icon aria-hidden />{p.name}</Link>;
  const tabs = ["", "content", "calendar", "numbers"].map((x) => PAGES.find((p) => p.path === x)!);
  return <div className="app">
    <nav className="side" aria-label="Main"><Link to="/" className="brand"><img src="/icon.jpg" alt="" />Sinced growth</Link>
      {PAGES.map((p, i) => [p.group && p.group !== PAGES[i - 1]?.group ? <small key={"g" + i}>{p.group}</small> : null, link(p)])}
      {s.data.needs_password && <Button kind="plain" sm onClick={() => api("/logout", "POST").then(() => location.reload(), say)}>Sign out</Button>}</nav>
    <main className="main"><Catch at={here}>{page ? <Suspense fallback={<Bones />}><page.view /></Suspense> : <><h1>Nothing here</h1><p><Link to="/">Back to today</Link></p></>}</Catch></main>
    <nav className="tabbar" aria-label="Main">{tabs.map((p) => link(p, ""))}<button onClick={() => setMore(true)} aria-current={!tabs.includes(page!) ? "page" : undefined}><MoreHorizontal aria-hidden />More</button></nav>
    {more && <Sheet title="Everything" onClose={() => setMore(false)}><div className="side" style={{ display: "flex", position: "static", height: "auto", padding: 0 }}>{PAGES.map((p) => link(p))}</div></Sheet>}
    <Routine /><Toasts />
  </div>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
