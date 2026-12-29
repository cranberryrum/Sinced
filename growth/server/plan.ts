// Fills empty days in the calendar from the bank. Plain rules, so it's instant and explainable.
import type { Rec } from "../shared/schema.ts";
import { addDays } from "./numbers.ts";

type C = Rec<"content">;
/** One piece a day. Approved and starred first, never the same territory twice running, big jobs kept for weekends. */
export function fill(all: C[], from: string, days: number, perWeek = 7, campaigns: Rec<"campaign">[] = []): { id: string; scheduled_for: string }[] {
  const taken = new Map<string, C>(), out: { id: string; scheduled_for: string }[] = [];
  for (const c of all) if (c.scheduled_for && c.status !== "parked") taken.set(c.scheduled_for, c);
  // A week that already holds enough is left alone
  const monday = (d: string) => addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7)), week = new Map<string, number>();
  for (const c of all) if (c.scheduled_for && c.status !== "parked") week.set(monday(c.scheduled_for), (week.get(monday(c.scheduled_for)) ?? 0) + 1);
  // A campaign's pieces only make sense while it runs
  const runs = new Map(campaigns.map((c) => [c.id, c]));
  const fits = (c: C, day: string) => { const r = c.campaign_id ? runs.get(c.campaign_id) : undefined; return !r || ((!r.starts || day >= r.starts) && (!r.ends || day <= r.ends)); };
  let pool = all.filter((c) => !c.scheduled_for && ["idea", "draft", "approved"].includes(c.status));
  const rank = (c: C) => (c.status === "approved" ? 40 : c.status === "draft" ? 15 : 0) + (c.starred ? 20 : 0);
  // Fewer than seven a week: keep the days people are most likely to be around, midweek and Sunday first
  const order = [3, 0, 2, 4, 1, 6, 5], allowed = new Set(order.slice(0, Math.max(1, Math.min(7, perWeek))));
  for (let i = 0; i < days && pool.length; i++) {
    const day = addDays(from, i), dow = new Date(day + "T12:00:00Z").getUTCDay();
    if (taken.has(day) || !allowed.has(dow) || (week.get(monday(day)) ?? 0) >= perWeek) continue;
    const can = pool.filter((c) => fits(c, day));
    if (!can.length) continue;
    const near = [-1, -2, -3, 1].map((n) => taken.get(addDays(day, n))), weekend = dow === 0 || dow === 6;
    const score = (c: C) => rank(c) - (near[0]?.territory === c.territory || near[3]?.territory === c.territory ? 100 : 0) - (near[1]?.territory === c.territory ? 25 : 0) - (near[2]?.territory === c.territory ? 10 : 0)
      - (near[0]?.platform === c.platform ? 12 : 0) - (c.effort === "L" && !weekend ? 25 : 0);
    const best = can.reduce((a, b) => (score(b) > score(a) ? b : a));
    pool = pool.filter((c) => c !== best); taken.set(day, best); week.set(monday(day), (week.get(monday(day)) ?? 0) + 1); out.push({ id: best.id, scheduled_for: day });
  }
  return out;
}
