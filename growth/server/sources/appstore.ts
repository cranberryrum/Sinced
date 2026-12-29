// App Store numbers. Two kinds: public (search positions and listings, no key)
// and private (downloads and reviews, with an App Store Connect key).
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { config } from "../config.ts";
import { change, create, knownReviews, list, putMetric, transaction } from "../db.ts";
import { addDays, today } from "../numbers.ts";
import { getJSON, getRes, SourceError } from "./http.ts";
import { parseSales } from "./csv.ts";

/** Position in Apple's public search API. Close to what people see, not identical to it. */
export async function checkRank(id: string) {
  const k = list("keyword").find((x) => x.id === id);
  if (!k) throw new SourceError("That keyword is gone.");
  const country = (/-([a-z]{2})$/i.exec(k.locale)?.[1] ?? "US").toLowerCase();
  const r = await getJSON(`https://itunes.apple.com/search?${new URLSearchParams({ term: k.term, entity: "software", country, limit: "200" })}`, {}, "Apple’s search");
  if (!Array.isArray(r?.results)) throw new SourceError("Apple’s search answered in a shape this app doesn’t know.");
  const i = (r.results as { trackId: number }[]).findIndex((x) => String(x.trackId) === config.asc.appId), rank = i < 0 ? null : i + 1, on = today();
  // The history is on the record itself, so a check needs no earlier version of its own
  return change("keyword", id, { rank, rank_checked: new Date().toISOString(), rank_history: [...k.rank_history.filter((h) => h.on !== on), { on, rank }].slice(-120) }, "Checked position", false)!.rec;
}
export async function lookup(ids: string[], country = "us") {
  const clean = ids.filter((x) => /^\d+$/.test(x)).slice(0, 50);
  if (!clean.length) return [];
  const r = await getJSON(`https://itunes.apple.com/lookup?${new URLSearchParams({ id: clean.join(","), country })}`, {}, "the App Store");
  if (!Array.isArray(r?.results)) throw new SourceError("The App Store answered in a shape this app doesn’t know.");
  // Our own app came along: note how many people have rated it. Each country has its own count, so only the main one is kept
  const us = (r.results as any[]).find((a) => String(a?.trackId) === config.asc.appId);
  if (country === "us" && Number.isInteger(us?.userRatingCount)) putMetric({ on: today(), key: "ratings", value: us.userRatingCount, source: "connected", note: "App Store, United States" });
  return (r.results as any[]).map((a) => ({ id: String(a.trackId), name: a.trackName, seller: a.sellerName, price: a.formattedPrice, rating: a.averageUserRating ?? null, ratings: a.userRatingCount ?? 0, version: a.version, updated: a.currentVersionReleaseDate, description: a.description, icon: a.artworkUrl100, screenshots: a.screenshotUrls, url: a.trackViewUrl }));
}

const ready = () => !!(config.asc.issuer && config.asc.keyId && config.asc.keyPath);
export const ascStatus = () => ({ key: ready(), vendor: !!config.asc.vendor });
function token() {
  if (!ready()) throw new SourceError("Add the App Store Connect key to growth/.env first.");
  let key;
  try { key = createPrivateKey(readFileSync(config.asc.keyPath)); } catch { throw new SourceError("Couldn’t read the .p8 file at ASC_PRIVATE_KEY_PATH."); }
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const body = `${b({ alg: "ES256", kid: config.asc.keyId, typ: "JWT" })}.${b({ iss: config.asc.issuer, iat: now, exp: now + 900, aud: "appstoreconnect-v1" })}`;
  return `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
export async function syncSales(days = 30) {
  if (!config.asc.vendor) throw new SourceError("Add ASC_VENDOR_NUMBER to growth/.env first.");
  const auth = { authorization: `Bearer ${token()}`, accept: "application/a-gzip" };
  let rows = 0;
  // Apple finishes a day's report the next morning, so start with yesterday
  for (let i = 1; i <= days; i++) {
    const on = addDays(today(), -i);
    const q = new URLSearchParams({ "filter[frequency]": "DAILY", "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY", "filter[vendorNumber]": config.asc.vendor, "filter[reportDate]": on });
    const r = await getRes(`https://api.appstoreconnect.apple.com/v1/salesReports?${q}`, { headers: auth, signal: AbortSignal.timeout(30_000) }, "App Store Connect", [404]);
    if (r.status === 404) continue; // no sales that day, or not ready yet
    let units: number | null = null;
    try { const b = Buffer.from(await r.arrayBuffer()); units = parseSales((b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString("utf8"), config.asc.appId); } catch {}
    if (units === null) throw new SourceError(`The sales report for ${on} came back broken. Nothing was saved for that day.`);
    putMetric({ on, key: "downloads", value: units, source: "connected", note: "App Store Connect sales report" });
    rows++;
  }
  return { rows };
}
export async function syncReviews() {
  const r = await (await getRes(`https://api.appstoreconnect.apple.com/v1/apps/${config.asc.appId}/customerReviews?sort=-createdDate&limit=100`, { headers: { authorization: `Bearer ${token()}` } }, "App Store Connect")).json().catch(() => null) as { data?: { id: string; attributes: any }[] } | null;
  if (!Array.isArray(r?.data) || r.data.some((x) => !x?.id || !x.attributes)) throw new SourceError("App Store Connect answered in a shape this app doesn’t know.");
  const all = r.data, have = knownReviews(); let rows = 0;
  transaction(() => { for (const { id, attributes: a } of all) if (!have.has(id)) { create("review", { rating: a.rating, title: a.title ?? "", body: a.body ?? "", author: a.reviewerNickname ?? "", country: a.territory ?? "", on: String(a.createdDate).slice(0, 10), source: "app_store_connect", external_id: id }); rows++; } });
  return { rows };
}
