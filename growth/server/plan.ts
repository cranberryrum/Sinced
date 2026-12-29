// Fills empty days in the calendar from the bank. Plain rules, so it's instant and explainable.
import type { Rec } from "../shared/schema.ts";
import { addDays } from "./numbers.ts";

type C = Rec<"content">;
/** One piece a day. Approved and starred first, never the same territory twice running, big jobs kept for weekends. */
export function fill(all: C[], from: string, days: number, perWeek = 7): { id: string; scheduled_for: string }[] {
  const taken = new Map<string, C>(), out: { id: string; scheduled_for: string }[] = [];
  for (const c of all) if (c.scheduled_for && c.status !== "parked") taken.set(c.scheduled_for, c);
  let pool = all.filter((c) => !c.scheduled_for && ["idea", "draft", "approved"].includes(c.status));
  const rank = (c: C) => (c.status === "approved" ? 40 : c.status === "draft" ? 15 : 0) + (c.starred ? 20 : 0);
  // Fewer than seven a week: keep the days people are most likely to be around, midweek and Sunday first
  const order = [3, 0, 2, 4, 1, 6, 5], allowed = new Set(order.slice(0, Math.max(1, Math.min(7, perWeek))));
  for (let i = 0; i < days && pool.length; i++) {
    const day = addDays(from, i), dow = new Date(day + "T12:00:00Z").getUTCDay();
    if (taken.has(day) || !allowed.has(dow)) continue;
    const near = [-1, -2, -3, 1].map((n) => taken.get(addDays(day, n))), weekend = dow === 0 || dow === 6;
    const score = (c: C) => rank(c) - (near[0]?.territory === c.territory || near[3]?.territory === c.territory ? 100 : 0) - (near[1]?.territory === c.territory ? 25 : 0) - (near[2]?.territory === c.territory ? 10 : 0)
      - (near[0]?.platform === c.platform ? 12 : 0) - (c.effort === "L" && !weekend ? 25 : 0);
    const best = pool.reduce((a, b) => (score(b) > score(a) ? b : a));
    pool = pool.filter((c) => c !== best); taken.set(day, best); out.push({ id: best.id, scheduled_for: day });
  }
  return out;
}
