// Real app numbers from PostHog's query API. Read-only, counts only.
import { config } from "../config.ts";
import { putMetric, transaction } from "../db.ts";
import { METRICS, type MetricKey } from "../../shared/schema.ts";
import { addDays, today } from "../numbers.ts";
import { SourceError, getJSON } from "./http.ts";

async function query(sql: string): Promise<unknown[][]> {
  const r = await getJSON(`${config.posthog.host}/api/projects/${encodeURIComponent(config.posthog.project)}/query/`, {
    method: "POST", headers: { authorization: `Bearer ${config.posthog.key}`, "content-type": "application/json" }, body: JSON.stringify({ query: { kind: "HogQLQuery", query: sql } }),
  }, "PostHog");
  if (!Array.isArray(r?.results) || !r.results.every(Array.isArray)) throw new SourceError("PostHog answered in a shape this app doesn’t know.");
  return r.results;
}
const DAILY: [string, MetricKey][] = [["app_installed", "installs"], ["event_created", "counters_created"], ["milestone_reached", "milestones"], ["share_opened", "shares_opened"], ["share_completed", "shares"], ["tip_purchased", "tips"]];

export async function syncPosthog(days = 90) {
  if (!config.posthog.key) throw new SourceError("Add POSTHOG_PERSONAL_API_KEY to growth/.env first.");
  const real = "properties.build_type = 'appstore'", now = today(), first = addDays(now, -days);
  // Whole days only: cutting at this time of day would shrink the oldest day a little more on every sync
  const recent = `toDate(timestamp) >= toDate('${first}')`;
  const [counts, active, month, day1] = await Promise.all([
    query(`SELECT toString(toDate(timestamp)) AS d, event, count() FROM events WHERE ${real} AND ${recent} AND event IN (${DAILY.map(([e]) => `'${e}'`).join(",")}) GROUP BY d, event ORDER BY d LIMIT 10000`),
    query(`SELECT toString(toDate(timestamp)) AS d, count(DISTINCT distinct_id) FROM events WHERE ${real} AND event IN ('app_opened', 'widget_heartbeat') AND ${recent} GROUP BY d ORDER BY d LIMIT 10000`),
    query(`SELECT count(), countIf(n > 1), countIf(w = 1) FROM (SELECT distinct_id, count(DISTINCT toDate(timestamp)) AS n, max(if(event = 'widget_heartbeat' OR toString(properties.has_widget) IN ('true', '1'), 1, 0)) AS w FROM events WHERE ${real} AND timestamp > now() - INTERVAL 30 DAY GROUP BY distinct_id)`),
    // Their very first counter, against the day they installed. Someone who made none has no such day
    query(`SELECT toString(i) AS d, countIf(made > 0 AND c = i) FROM (SELECT distinct_id, toDate(minIf(timestamp, event = 'app_installed')) AS i, toDate(minIf(timestamp, event = 'event_created')) AS c, countIf(event = 'app_installed') AS installed, countIf(event = 'event_created') AS made FROM events WHERE ${real} AND event IN ('app_installed', 'event_created') GROUP BY distinct_id HAVING installed > 0) WHERE i >= toDate('${first}') GROUP BY d ORDER BY d LIMIT 10000`),
  ]);
  // No events at all means the wrong project or key, not three months in which nothing happened
  if (!counts.length && !active.length && !Number(month[0]?.[0])) throw new SourceError("PostHog has no App Store events for this project, so nothing was saved. Check POSTHOG_PROJECT_ID and POSTHOG_HOST.");
  const keys = new Map(DAILY), seen = new Set<string>();
  let rows = 0;
  const put = (on: string, key: MetricKey, value: number) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || !Number.isFinite(value)) throw new SourceError("PostHog answered in a shape this app doesn’t know.");
    seen.add(`${on}|${key}`); putMetric({ on, key, value, source: "connected", note: "PostHog, App Store builds" }); rows++;
  };
  transaction(() => {
    for (const [d, e, n] of counts) { const k = keys.get(String(e)); if (k) put(String(d), k, Number(n)); }
    for (const [d, n] of day1) put(String(d), "activated", Number(n));
    // PostHog leaves out days with nothing. From the first day an event was seen they're real zeros, and must beat an
    // older hand-entered number for that day. Before that, nobody was counting
    for (const k of [...keys.values(), "activated"] as const) {
      const from = [...seen].filter((x) => x.endsWith(`|${k}`)).sort()[0]?.slice(0, 10);
      if (from && METRICS[k].sum) for (let d = from; d <= now; d = addDays(d, 1)) if (!seen.has(`${d}|${k}`)) put(d, k, 0);
    }
    for (const [d, n] of active) put(String(d), "active_users", Number(n));
    const [people, back, widgets] = (month[0] ?? []).map(Number);
    if (people) { put(now, "active_users_30d", people); put(now, "returned_30d", back ?? 0); put(now, "widget_share", Math.round(((widgets ?? 0) / people) * 100)); }
  });
  return { rows };
}
