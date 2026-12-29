// What Sinced can and can't do today. The AI is told this, and generated copy is
// checked against it. Update it with each release.
export const APP = {
  name: "Sinced: Days Since Counter", id: "6799975298", url: "https://apps.apple.com/app/id6799975298", version: "2.1 live, 2.2 in review since 2026-12-29",
  exists: [
    "Counters for the time since any moment, in minutes to years", "Small, two-counter and Lock Screen widgets, and a Control Center button",
    "8 pattern themes, photo backgrounds, 4 card styles (7 from 2.2)", "Milestones at 1, 7, 14, 30, 60, 90, 100, 180, 365, 500 and 730 days, then every hundred days and every year",
    "Goals and reminders", "Resets with notes, undo for a reset (any reset from 2.2), a calendar of runs", "Private counters behind Face ID", "iCloud sync and backup. No account, no ads",
    "From 2.2: seven share cards (Look, Horizon, Rings, Pile, Spiral, Receipt, Bloom)", "From 2.2: 12 app icons whose eyes follow your finger", "Free, with optional tips. iPhone only, iOS 18 or later, English only",
  ],
  missing: ["countdowns or days until", "dark mode", "Apple Watch", "Android", "iPad layout", "large widget", "languages other than English", "yearly recap", "friends or social features", "referral rewards"],
};

export type Flag = { level: "stop" | "check"; text: string };
const CLAIMS: [RegExp, string][] = [
  [/\b(count ?downs?|counts? down|days until|counting down)\b/i, "Sinced has no countdowns"],
  [/\bdark mode\b/i, "Sinced has no dark mode"], [/\bapple watch|\bwatch app\b/i, "Sinced has no Apple Watch app"],
  [/\bandroid|google play\b/i, "Sinced is iPhone only"], [/\bipad\b/i, "Sinced has no iPad layout"],
  [/\b(ai[- ]powered|uses ai)\b/i, "Sinced has no AI features"],
  [/\b(#1|number one|best app|most popular|millions of|thousands of (people|users))\b/i, "No proof for this claim"],
  [/\b(proven|guaranteed|clinically|cure|treats?)\b.{0,40}\b(habit|addict|anxiety|depress|sober)/i, "Reads like a health claim"],
];
/** Problems in public copy. "stop" means it would be untrue; "check" is house style. */
export function lint(copy: string): Flag[] {
  const flags: Flag[] = [];
  // Saying plainly what the app doesn't do is fine: "no Android version yet"
  for (const [re, text] of CLAIMS) {
    const m = re.exec(copy);
    if (m && !/\b(no|not|without|isn[’']t|doesn[’']t|never|yet)\b[^.\n]{0,24}$/i.test(copy.slice(Math.max(0, m.index - 40), m.index))) flags.push({ level: "stop", text });
  }
  if (/!/.test(copy)) flags.push({ level: "check", text: "Exclamation mark" });
  if (/\p{Extended_Pictographic}/u.test(copy)) flags.push({ level: "check", text: "Emoji" });
  if (/\b(game[- ]changer|unlock|elevate|supercharge|seamless|effortless|journey|embark|revolutioni[sz]e)\b/i.test(copy)) flags.push({ level: "check", text: "Sounds like an advert" });
  if (/—/.test(copy)) flags.push({ level: "check", text: "Em dash" });
  return flags;
}
