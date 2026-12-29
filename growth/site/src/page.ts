// "How long since?" No server, no storage, no tracking: a counter lives in the
// page, and in the part of its link after the #, which browsers keep to themselves.
import { clean, commas, count, fileName, files, find, fontsReady, FORMATS, isDay, png, save, say, shift, spoken, svg, THEMES, THEME_NAMES, type Format, type ThemeName } from "../../web/src/cards/index.ts";

files.base = "./";
/** From App Store Connect, Analytics, Campaigns. While it's empty the button is a plain link and nothing is credited */
const PROVIDER_TOKEN = "";
const CAMPAIGN = "web-since", APP = "6799975298";
const CARDS = ["look", "classic", "pile", "spiral", "horizon", "rings", "bloom", "receipt", "together", "rosette"] as const;
const IDEAS = ["Moved in", "Last haircut", "We met", "Started the new job"];
const MILESTONES = [7, 14, 30, 60, 90, 100, 180, 365, 500, 730];
const TITLE = 40, EARLIEST = Date.UTC(1900, 0, 1) / 1000, DAY = 86400;

type State = { label: string; /** Seconds since 1970 */ since: number | null; theme: ThemeName; card: (typeof CARDS)[number]; format: Format };
const s: State = { label: "", since: null, theme: "waves", card: "look", format: "1:1" };
let shared = false;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const now = () => Math.floor(Date.now() / 1000);
/** Whole days of 24 hours, the way the app counts them */
const days = () => Math.max(0, Math.floor((now() - s.since!) / DAY));

// ── The link ──
/** Everything in a link is checked: anything odd and the whole link is refused */
function read(hash: string): Partial<State> | null | "bad" {
  if (hash.length < 2) return null;
  if (hash.length > 1000) return "bad";
  let q: URLSearchParams; try { q = new URLSearchParams(hash.slice(1)); } catch { return "bad"; }
  const at = q.get("s") ?? "", since = Number(at), theme = q.get("th") ?? "waves", card = q.get("c") ?? "look";
  if (q.get("v") !== "1" || !/^-?\d{1,11}$/.test(at) || since < EARLIEST || since > now() || !Object.hasOwn(THEMES, theme) || !(CARDS as readonly string[]).includes(card)) return "bad";
  return { label: tidy(q.get("t") ?? ""), since, theme: theme as ThemeName, card: card as State["card"] };
}
const tidy = (t: string) => [...clean({ label: t }).label.replace(/\s+/g, " ")].slice(0, TITLE).join("").trim();
const hash = () => "#" + new URLSearchParams({ v: "1", t: tidy(s.label), s: String(s.since), th: s.theme, c: s.card });

// ── Drawing ──
const params = () => clean({ label: tidy(s.label) || "it happened", number: days(), theme: s.theme, format: s.format });
const markup = (html: string) => { const t = document.createElement("template"); t.innerHTML = html; return t.content; };
let drawn = "";
function draw() {
  const has = s.since !== null, box = $("card");
  document.body.classList.toggle("shared", shared);
  for (const id of ["live", "actions"]) $(id).hidden = !has;
  $("dress").hidden = !has || shared; $("own").hidden = !shared; $("share").className = shared ? "" : "main"; $("link").hidden = shared;
  // The App Store link waits at the foot, and comes up beside the picture once there is one
  const store = $("store"), up = store.parentElement!.id === "actions"; if (has && !up) $("share").after(store); else if (!has && up) $("store-home").append(store);
  box.dataset.f = has ? s.format : "1:1";
  const key = JSON.stringify([s, has && days()]);
  if (key !== drawn) {
    drawn = key;
    if (!has) { const p = clean({ title: s.label.trim() ? `How long since ${params().label.replace(/^./u, (c) => c.toLowerCase())}?` : "How long do you think it’s been?", note: "Pick a date to see", theme: s.theme }); box.replaceChildren(markup(svg(find("guess")!, p))); box.setAttribute("aria-label", p.title); }
    else { const p = params(), t = find(s.card)!; box.replaceChildren(markup(svg(t, p))); box.setAttribute("aria-label", spoken(t, p));
      if (!shared) $("cards").querySelectorAll<HTMLElement>("button").forEach((b) => { const id = b.dataset.v!; b.firstElementChild!.replaceChildren(markup(svg(find(id)!, { ...p, format: "1:1" }))); }); }
    box.setAttribute("role", "img"); next();
  }
  document.querySelectorAll<HTMLElement>("#cards button, #themes button, #formats button").forEach((b) => b.setAttribute("aria-pressed", String([s.card, s.theme, s.format].includes(b.dataset.v as never))));
  tick();
}
function tick() {
  if (s.since === null) return;
  const x = Math.max(0, now() - s.since), parts: [number, string][] = [[Math.floor(x / DAY), "day"], [Math.floor(x / 3600) % 24, "hour"], [Math.floor(x / 60) % 60, "minute"], [x % 60, "second"]], live = $("live");
  if (!live.childElementCount) for (const _ of parts) { const d = document.createElement("span"); d.append(document.createElement("b"), document.createElement("span")); live.append(d); }
  parts.forEach(([v, w], i) => { const d = live.children[i]!; d.firstElementChild!.textContent = commas(v); d.lastElementChild!.textContent = v === 1 ? w : w + "s"; });
}
/** The next number worth noticing, and the day it lands on */
function next() {
  const el = $("next"); el.hidden = s.since === null; if (s.since === null) return;
  const n = days(), to = MILESTONES.find((m) => m > n) ?? Math.min((Math.floor(n / 100) + 1) * 100, (Math.floor(n / 365) + 1) * 365);
  el.textContent = `Day ${commas(to)} falls on ${new Date((s.since + to * DAY) * 1000).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`;
}
/** Shows a change, and keeps your own counter in the address bar so a reload doesn't lose it */
function changed() { if (!shared) history.replaceState({ mine: true }, "", s.since === null ? location.pathname + location.search : hash()); $("said").textContent = ""; draw(); }

// ── Making one ──
function readDate() {
  const d = $<HTMLInputElement>("date"), t = $<HTMLInputElement>("time").value, hint = $("date-hint"), at = isDay(d.value) ? Math.floor(+new Date(`${d.value}T${t || "00:00"}`) / 1000) : NaN;
  const wrong = !d.value ? "" : !Number.isFinite(at) || at < EARLIEST ? "Pick a date after 1900." : at > now() ? "That hasn’t happened yet. Pick a day that has." : "";
  hint.textContent = wrong; hint.classList.toggle("bad", !!wrong); d.setAttribute("aria-invalid", String(!!wrong));
  s.since = d.value && !wrong ? at : null; changed();
}
function fillForm() {
  $<HTMLInputElement>("label").value = s.label;
  if (s.since === null) { $<HTMLInputElement>("date").value = $<HTMLInputElement>("time").value = ""; return; }
  const d = new Date(s.since * 1000), clock = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  $<HTMLInputElement>("date").value = d.toLocaleDateString("en-CA"); $<HTMLInputElement>("time").value = clock === "00:00" ? "" : clock;
}
function open() {
  const r = read(location.hash), mine = !!history.state?.mine, problem = $("problem");
  problem.hidden = r !== "bad"; shared = !!r && r !== "bad" && !mine; drawn = "";
  Object.assign(s, { label: "", since: null, format: "1:1" }, r && r !== "bad" ? r : {});
  if (r === "bad") { problem.textContent = "That link didn’t work. Pick a date instead."; history.replaceState(null, "", location.pathname + location.search); }
  $("h1").textContent = shared ? s.label || "How long it’s been" : "How long since?"; $("intro").textContent = shared ? "Someone’s counting, and sent you the number." : "Guess first. Then pick the date.";
  $("share").textContent = canShare ? "Share the picture" : "Save the picture"; fillForm(); draw();
}
const canShare = (() => { try { return matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch { return false; } })();
const tell = (t: string) => { $("said").textContent = t; };

for (const idea of IDEAS) { const b = document.createElement("button"); b.type = "button"; b.textContent = idea; b.onclick = () => { s.label = $<HTMLInputElement>("label").value = idea; changed(); $("date").focus(); }; $("ideas").append(b); }
const choice = (box: string, v: string, name: string, inside: Node | string, pick: () => void) => { const b = document.createElement("button"); b.type = "button"; b.dataset.v = v; b.append(inside); if (typeof inside !== "string") b.setAttribute("aria-label", name); b.onclick = () => { pick(); changed(); }; $(box).append(b); return b; };
for (const id of CARDS) choice("cards", id, find(id)!.name, document.createElement("span"), () => { s.card = id; }).append(find(id)!.name);
for (const id of THEME_NAMES) { const i = document.createElement("i"), j = document.createElement("i"); i.style.background = THEMES[id].bg; j.style.background = THEMES[id].pop; i.append(j); choice("themes", id, THEMES[id].name, i, () => { s.theme = id; }).title = THEMES[id].name; }
for (const id of Object.keys(FORMATS) as Format[]) choice("formats", id, "", FORMATS[id].name, () => { s.format = id; });
$("label").oninput = () => { s.label = $<HTMLInputElement>("label").value; changed(); };
$("date").oninput = $("time").oninput = readDate;
$("date").setAttribute("max", new Date().toLocaleDateString("en-CA"));
$("own").onclick = () => { shared = false; history.pushState({ mine: true }, "", location.pathname + location.search); Object.assign(s, { label: "", since: null, card: "look" }); $("h1").textContent = "How long since?"; $("intro").textContent = "Guess first. Then pick the date."; fillForm(); drawn = ""; draw(); $("label").focus(); };
$("share").onclick = async () => {
  // Marked busy, not disabled: disabling a button throws keyboard focus back to the top
  const b = $("share"); if (b.getAttribute("aria-disabled") === "true") return; b.setAttribute("aria-disabled", "true");
  try {
    const p = params(), name = fileName(p.label, p), blob = await png(find(s.card)!, p), file = new File([blob], name, { type: "image/png" });
    if (canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] }); else { save(blob, name); tell("Saved to your downloads."); }
  } catch (e) { if ((e as Error).name !== "AbortError") tell("The picture couldn’t be made. Try again."); } finally { b.removeAttribute("aria-disabled"); }
};
$("link").onclick = async () => { try { await navigator.clipboard.writeText(location.href.split("#")[0] + hash()); tell("Copied. Anyone with the link sees the words and the date."); } catch { tell("Your browser blocked copying. Copy the address at the top instead."); } };
$<HTMLAnchorElement>("store").href = PROVIDER_TOKEN ? `https://apps.apple.com/app/apple-store/id${APP}?pt=${encodeURIComponent(PROVIDER_TOKEN)}&ct=${CAMPAIGN}&mt=8` : `https://apps.apple.com/app/id${APP}`;

// ── Between two dates ──
const many = (n: number, w: string) => `${commas(n)} ${w}${n === 1 ? "" : "s"}`;
function facts() {
  const a = $<HTMLInputElement>("from").value, b = $<HTMLInputElement>("to").value, box = $("facts"); box.replaceChildren();
  if (!isDay(a) || !isDay(b)) return;
  const [x, y] = a <= b ? [a, b] : [b, a], n = count(x, y, "day"), m = count(x, y, "month"), list: string[] = [], add = (t: string) => list.push(t);
  if (n) {
    add(`From ${say(x, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} to ${say(y, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`);
    if (n >= 7) add(`${many(Math.floor(n / 7), "week")}${n % 7 ? ` and ${many(n % 7, "day")}` : " exactly"}.`);
    if (m) { let left = 0; while (count(x, shift(y, -left - 1), "month") === m) left++; const yrs = Math.floor(m / 12); add(`${[yrs && many(yrs, "year"), m % 12 && many(m % 12, "month"), left && many(left, "day")].filter(Boolean).join(", ")} on the calendar.`); }
    const first = new Date(x + "T12:00:00Z").getUTCDay(); let work = Math.floor(n / 7) * 5; for (let i = 0; i < n % 7; i++) if (![0, 6].includes((first + i) % 7)) work++;
    add(`${many(work, "weekday")} and ${many(n - work, "weekend day")}, counting the first day and not the last.`);
    if (n >= 60) add(`About ${many(Math.round(n / 29.53), "full moon")}.`);
    if (n >= 30) { const laps = n / 365.25; add(laps < 1 ? `The Earth gets ${Math.round(laps * 100)}% of the way round the Sun.` : `The Earth goes round the Sun ${laps.toFixed(1)} times.`); }
  } else add("That’s the same day.");
  const head = document.createElement("b"), ul = document.createElement("ul"); head.textContent = many(n, "day"); for (const t of list) { const li = document.createElement("li"); li.textContent = t; ul.append(li); } box.append(head, ul);
}
$("from").oninput = $("to").oninput = facts;

// The eyes watch the pointer, or whichever box you're typing in
const watch = (x: number, y: number) => document.querySelectorAll<HTMLElement>("#eyes i").forEach((i) => { const r = i.getBoundingClientRect(), dx = x - r.x - r.width / 2, dy = y - r.y - r.height / 2, d = Math.max(1, Math.hypot(dx, dy)), k = Math.min(1, d / 120); (i.firstElementChild as HTMLElement).style.transform = `translate(${(dx / d) * r.width * 0.2 * k}px, ${(dy / d) * r.height * 0.2 * k}px)`; });
addEventListener("pointermove", (e) => watch(e.clientX, e.clientY), { passive: true });
addEventListener("focusin", (e) => { const r = (e.target as HTMLElement).getBoundingClientRect(); watch(r.x + 40, r.y + r.height / 2); });
addEventListener("hashchange", open); addEventListener("popstate", open);

await fontsReady().catch(() => {});
open();
setInterval(() => { if (s.since === null || document.hidden) return; if (!drawn.endsWith(`,${days()}]`)) draw(); else tick(); }, 1000);
