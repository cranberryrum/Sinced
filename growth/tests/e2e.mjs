// Clicks through the main jobs in a real browser, on a computer and on a phone, with a throwaway data folder.
// AI answers come from a stand-in, so this costs nothing. Needs Playwright: npm i -g playwright && playwright install chromium
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";

const need = createRequire(import.meta.url);
let pw;
for (const at of ["playwright", ...[() => join(execSync("npm root -g").toString().trim(), "playwright")]]) try { pw = need(typeof at === "string" ? at : at()); break; } catch {}
if (!pw) { console.error("Playwright isn’t installed. Run: npm i -g playwright && playwright install chromium"); process.exit(1); }

const root = resolve(import.meta.dirname, ".."), dir = mkdtempSync(join(tmpdir(), "growth-e2e-")), bin = join(dir, "bin");
const piece = { title: "Stand-in piece", territory: "odd", concept: "A stand-in idea.", hook: "Nine years. Same towel.", beats: [{ label: "0–2s", say: "Guess.", show: "A towel" }], caption: "c", cta: "Guess below.", visual: "v", production: "p", distribution: "d", audience: "a", hypothesis: "h", effort: "S" };
mkdirSync(bin);
writeFileSync(join(bin, "claude"), `#!${process.execPath}
if (process.argv.includes("--version")) { console.log("0.0.0 (stand-in)"); process.exit(0); }
const schema = process.argv[process.argv.indexOf("--json-schema") + 1] || "";
let input = ""; process.stdin.on("data", (d) => input += d).on("end", () => setTimeout(() => {
  if (input.includes("PLEASE FAIL")) return console.log(JSON.stringify({ is_error: true, result: "Stand-in failure" }));
  const data = schema.includes('"recommendations"') ? { recommendations: [{ title: "Film the towel first", why: "It’s quick.", action: "Find the towel.", kind: "publish", evidence: [], confidence: "low", minutes: 10, to: "" }] } : schema.includes('"pieces"') ? { pieces: [${JSON.stringify(piece)}] } : { answer: "Post the towel one.\\n\\nIt’s the smallest job.", evidence: ["26 drafts are waiting"], unknowns: ["Views"], actions: [], confidence: "low" };
  console.log(JSON.stringify({ is_error: false, result: "", structured_output: data, modelUsage: { "stand-in": {} }, total_cost_usd: 0 }));
}, 700));
`, { mode: 0o755 });

const port = await new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: join(dir, "data"), APP_PASSWORD: "", AI_PROVIDER: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "", POSTHOG_PERSONAL_API_KEY: "", ASC_KEY_ID: "" };
const start = async () => { const s = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/index.ts"], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] }); for (let i = 0; i < 80; i++) { try { if ((await fetch(base + "/api/status")).ok) return s; } catch {} await new Promise((r) => setTimeout(r, 100)); } throw new Error("The server didn’t start"); };
const base = `http://127.0.0.1:${port}`;
let server = await start();
const browser = await pw.chromium.launch();

let good = 0; const bad = [];
const ok = (v, why) => { if (!v) throw new Error(why); };
async function group(name, size, tests) {
  const page = await browser.newPage(size), noise = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => noise.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && noise.push(m.text()));
  for (const [what, run] of Object.entries(tests)) {
    noise.length = 0;
    try { await run(page); ok(!noise.length, `browser error: ${noise[0]}`); good++; console.log(`  ok    ${name}: ${what}`); }
    catch (e) { bad.push(what); console.log(`  FAIL  ${name}: ${what}\n        ${String(e.message).split("\n").slice(0, 3).join("\n        ")}`); await page.screenshot({ path: join(tmpdir(), `growth-e2e-fail-${bad.length}.png`) }).catch(() => {}); }
  }
  await page.close();
}
const open = async (p, path) => { await p.goto(base + path); await p.locator("h1").first().waitFor(); await p.waitForLoadState("networkidle"); };
const btn = (at, name) => at.getByRole("button", { name }).first();
const rec = async (type, id) => (await fetch(`${base}/api/r/${type}/${id}`)).json();
const PAGES = ["/", "/advisor", "/content", "/calendar", "/videos", "/assets", "/strategy", "/campaigns", "/experiments", "/numbers", "/store", "/settings"];
const pages = async (p) => { for (const at of PAGES) { await open(p, at); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(w <= 0, `${at} is ${w}px too wide`); ok(!(await p.locator(".notice.bad").count()), `${at} shows a problem`); } };

await group("phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" }, {
  "every page opens, fits and has no errors": pages,
  "More leads to the other pages": async (p) => { await open(p, "/"); await btn(p, "More").click(); await p.getByRole("link", { name: "Strategy" }).last().click(); await p.getByRole("heading", { name: "Strategy", level: 1 }).waitFor(); },
  "a piece opens and closes": async (p) => { await open(p, "/content"); await p.locator('main a[href^="/content/"]').first().click(); await p.locator("dialog").waitFor(); await btn(p.locator("dialog"), "Close").click(); await p.locator("dialog").waitFor({ state: "detached" }); },
});
await group("computer", { viewport: { width: 1440, height: 900 } }, {
  "every page opens, fits and has no errors": pages,
  "an unknown address doesn’t leave a blank page": async (p) => { await open(p, "/nowhere"); ok((await p.locator("main").innerText()).length > 10, "blank"); },
  "AI writes a piece, and it’s saved as a draft": async (p) => {
    await open(p, "/content"); await btn(p, "Write new").click();
    const d = p.locator("dialog"); await d.getByRole("button", { name: /^Write/ }).last().click();
    await p.getByText("Nine years. Same towel.").first().waitFor({ timeout: 15000 });
    const all = await (await fetch(base + "/api/r/content")).json(), made = all.filter((c) => c.origin === "ai");
    ok(made.length >= 1 && made.every((c) => c.status === "draft"), "not a draft");
  },
  "an edit saves itself and survives a reload": async (p) => {
    await open(p, "/content/c-find-your-2026"); const f = p.locator("dialog").getByLabel("Call to action", { exact: false }).first();
    await f.fill("Edited by the test"); await f.press("Tab"); await p.waitForTimeout(900); await p.reload();
    await p.locator("dialog").waitFor(); ok((await p.locator("dialog").getByLabel("Call to action", { exact: false }).first().inputValue()) === "Edited by the test", "lost");
  },
  "a failed save keeps the words and offers another go": async (p) => {
    await open(p, "/content/c-find-your-2026"); await p.route("**/api/r/content/**", (r) => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"Test failure"}' }) : r.continue()));
    const f = p.locator("dialog").getByLabel("Call to action", { exact: false }).first(); await f.fill("Do not lose me"); await f.press("Tab");
    const again = p.locator("dialog").getByRole("button", { name: "Try again" }).first(); await again.waitFor();
    ok((await p.locator("dialog").getByLabel("Call to action", { exact: false }).first().inputValue()) === "Do not lose me", "the words were wiped");
    await p.unroute("**/api/r/content/**"); await again.click(); await p.waitForTimeout(700);
    ok((await rec("content", "c-find-your-2026")).cta === "Do not lose me", "the second go didn’t save");
  },
  "delete can be undone, with a sheet open": async (p) => {
    await open(p, "/content/c-find-your-2026"); await btn(p.locator("dialog"), "Delete").click(); await btn(p, "Undo").click(); await p.waitForTimeout(500);
    ok((await rec("content", "c-find-your-2026")).id === "c-find-your-2026", "still gone");
  },
  "duplicate opens the copy, and its message can be read over the sheet": async (p) => { await open(p, "/content/c-find-your-2026"); await btn(p.locator("dialog"), "Duplicate").click(); await p.getByText("You’re in the copy now", { exact: false }).waitFor(); ok(!p.url().includes("c-find-your-2026"), "same address"); ok(await p.evaluate(() => { const t = document.querySelector(".toast").getBoundingClientRect(); return !!document.elementFromPoint(t.x + t.width / 2, t.y + t.height / 2)?.closest(".toast"); }), "the message is covered"); },
  "a campaign can be written by hand": async (p) => { await open(p, "/campaigns"); await btn(p, "New campaign").click(); await btn(p.locator("dialog"), "Write it myself").click(); await p.waitForURL(/\/campaigns\/.+/); ok((await rec("campaign", p.url().split("/").pop())).status === "idea", "not saved"); },
  "starting an experiment locks its rule": async (p) => { await open(p, "/experiments/exp-watch-five"); await btn(p.locator("dialog"), "Start it today").click(); await p.waitForTimeout(700); ok((await rec("experiment", "exp-watch-five")).status === "running", "not running"); ok(!(await p.locator("dialog").getByRole("button", { name: "Edit decision rule" }).isVisible().catch(() => false)), "the rule can still be edited"); },
  "a reload right after typing doesn’t lose the words": async (p) => {
    await open(p, "/content/c-guess-the-sheets"); const f = () => p.locator("dialog").getByLabel("Call to action", { exact: false }).first();
    await f().fill("Typed a moment ago"); await p.waitForTimeout(150); await p.reload(); await p.locator("dialog").waitFor(); await p.waitForTimeout(400);
    ok((await f().inputValue()) === "Typed a moment ago", "lost");
  },
  "a piece with blanks can’t be approved": async (p) => {
    await open(p, "/content/c-guess-plant-court"); await p.locator("dialog").getByText("blank to fill in", { exact: false }).first().waitFor();
    ok(!(await p.locator("dialog").getByRole("button", { name: /^Approve/ }).count()), "Approve is offered");
    await btn(p.locator("dialog"), "Fill the first blank").click(); await p.waitForTimeout(500); ok(await p.evaluate(() => { const e = document.activeElement; return e.value?.slice(e.selectionStart, e.selectionEnd).startsWith("[FILL IN"); }), "the blank isn’t selected");
  },
  "eight quick clicks count as eight on a slow server": async (p) => {
    await p.route("**/api/r/experiment/**", async (r) => { if (r.request().method() === "PATCH") await new Promise((d) => setTimeout(d, 300)); await r.continue(); });
    await open(p, "/experiments/exp-watch-five"); const was = (await rec("experiment", "exp-watch-five")).sample_so_far ?? 0;
    const plus = p.locator("dialog").getByRole("button", { name: "One more" }).first(); for (let i = 0; i < 8; i++) { await plus.click(); await p.waitForTimeout(60); }
    await p.waitForTimeout(3500); await p.unroute("**/api/r/experiment/**"); const now = (await rec("experiment", "exp-watch-five")).sample_so_far; ok(now - was === 8, `counted ${now - was}`);
  },
  "a double click makes one record": async (p) => { const count = async () => (await (await fetch(base + "/api/r/content")).json()).length, was = await count(); await open(p, "/content"); await btn(p, "Start blank").dblclick(); await p.waitForTimeout(800); ok((await count()) - was === 1, `made ${(await count()) - was}`); },
  "a mangled address doesn’t leave a blank page": async (p) => { for (const at of ["/content/%E0%A4%A", "/calendar?on=2027-13-45"]) { await open(p, at); ok(!(await p.getByText("This page broke").count()), at); } },
  "strategy tabs all open": async (p) => { await open(p, "/strategy"); for (const t of ["Audience", "Messaging", "Channels", "Competitors", "Hypotheses", "Decisions"]) { await btn(p, t).click(); await p.waitForTimeout(150); ok((await p.locator("main").innerText()).length > 200, `${t} is empty`); } },
  "a number typed in shows with where it came from": async (p) => { await fetch(base + "/api/metrics", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify([{ on: new Date().toLocaleDateString("en-CA"), key: "page_views", value: 321, source: "manual" }]) }); await open(p, "/numbers"); await p.getByText("321").first().waitFor(); ok(await p.getByText("Entered by hand").count(), "no source"); },
  "an estimate never reaches a total": async (p) => { await fetch(base + "/api/metrics", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify([{ on: new Date().toLocaleDateString("en-CA"), key: "first_downloads", value: 98765, source: "estimate" }]) }); const s = JSON.stringify(await (await fetch(base + "/api/summary")).json()); ok(!s.includes("98765"), "it’s in the summary"); },
  "the advisor answers, and says what it doesn’t know": async (p) => { await open(p, "/advisor"); await btn(p, "What should I post today?").click(); await p.getByText("Post the towel one.").waitFor({ timeout: 15000 }); ok(await p.getByText("26 drafts are waiting").count(), "no evidence shown"); },
  "a failed AI answer is explained": async (p) => { await open(p, "/advisor"); await p.getByLabel("Your question").fill("PLEASE FAIL"); await btn(p, "Ask").click(); await p.getByRole("alert").first().waitFor({ timeout: 15000 }); },
  "a card can be saved to the library": async (p) => { await open(p, "/assets"); await p.getByRole("link", { name: /Look/ }).or(p.getByRole("button", { name: /Look/ })).first().click(); const d = p.locator("dialog"); await d.waitFor(); await d.getByRole("button", { name: /^Save/ }).first().click(); for (let i = 0; i < 20; i++) { if ((await (await fetch(base + "/api/r/asset")).json()).some((a) => a.kind === "card" && a.file)) return; await p.waitForTimeout(250); } ok(false, "nothing saved"); },
  "nothing pretends to be connected": async (p) => { await open(p, "/settings"); ok((await p.getByText("Not connected", { exact: false }).count()) >= 2, "says connected"); },
  "Escape closes a sheet and keeps the filter": async (p) => { await open(p, "/content?platform=carousel"); await p.locator('main a[href^="/content/"]').first().click(); await p.locator("dialog").waitFor(); await p.keyboard.press("Escape"); await p.locator("dialog").waitFor({ state: "detached" }); ok(p.url().includes("platform=carousel"), p.url()); },
  "a video plays, changes with its script and saves as an MP4": async (p) => {
    await open(p, "/videos"); ok((await p.locator(".v-item").count()) === 14, "not 14 videos waiting"); await p.locator(".v-item a").nth(2).click(); const d = p.locator("dialog");
    await d.locator(".v-screen svg").first().waitFor(); await d.getByLabel("Character").selectOption("dog"); await p.waitForTimeout(900); ok((await rec("content", "c-guess-the-sheets")).video.cast === "dog", "the character wasn’t saved");
    await btn(d, "Play the video").click(); await p.waitForTimeout(700); ok(Number(await d.locator("input[type=range]").inputValue()) > 0.3, "it didn’t play"); await btn(d, "Pause the video").click();
    await d.getByRole("button", { name: "Silent" }).click(); await p.waitForTimeout(500);
    const [file] = await Promise.all([p.waitForEvent("download", { timeout: 90000 }), btn(d, "Save the video").click()]); ok(file.suggestedFilename() === "2027-01-05-guess-the-sheets.mp4", file.suggestedFilename());
    const { readFileSync } = await import("node:fs"), b = readFileSync(await file.path()); ok(b.length > 200000 && b.subarray(4, 8).toString() === "ftyp", "not an MP4");
  },
  "a filmed script can be made here instead": async (p) => { await open(p, "/content/c-guess-plant-court?shoot=1"); await btn(p.locator("dialog"), "Make it here").click(); await p.locator("dialog .v-screen svg").first().waitFor(); ok((await rec("content", "c-guess-plant-court")).video, "nothing was saved"); },
  "a new week is reviewed by itself, once, from any page": async (p) => {
    const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(join(dir, "data", "growth.db")), old = JSON.stringify({ week: "2020-01-06", phase: "reviewing", fetched: [], missed: [], job: null, error: null, seen: true });
    db.prepare("INSERT INTO kv (k, v) VALUES ('weekly', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(old); db.close();
    await open(p, "/campaigns"); await p.waitForTimeout(3500); await open(p, "/"); await p.getByText("Your weekly review is ready", { exact: false }).waitFor(); await p.getByText("Film the towel first").first().waitFor();
    await p.reload(); await p.waitForTimeout(1500); const n = (await (await fetch(base + "/api/r/recommendation")).json()).filter((r) => r.title === "Film the towel first").length; ok(n === 1, `reviewed ${n} times`);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: false });
    await btn(p, "Got it").click(); await p.getByText("Your weekly review is ready", { exact: false }).waitFor({ state: "detached" });
  },
  "everything is still there after the server restarts": async (p) => { const gone = new Promise((r) => server.once("exit", r)); server.kill("SIGTERM"); await gone; server = await start(); ok((await rec("content", "c-find-your-2026")).cta === "Do not lose me", "lost"); await open(p, "/"); },
});
await browser.close();
const gone = new Promise((r) => server.once("exit", r)); server.kill("SIGTERM"); await gone; rmSync(dir, { recursive: true, force: true });
console.log(`\n${good} passed, ${bad.length} failed`); process.exit(bad.length ? 1 : 0);
