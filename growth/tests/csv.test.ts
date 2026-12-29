import { test } from "node:test";
import assert from "node:assert/strict";
import "./helpers.ts";
const { parseMetrics, parseSales, toCount, toDay } = await import("../server/sources/csv.ts");
const days = (text: string) => parseMetrics(text).values.map((v) => [v.on, v.key, v.value]);

test("an App Store Connect export: title lines, short dates, thousands, quotes, BOM", () => {
  const csv = '\uFEFFName,"Sinced: Days Since Counter"\r\nStart Date,11/1/26\r\nEnd Date,11/2/26\r\n\r\nDate,Impressions,Product Page Views,Mystery\r\n11/1/26,"1,204",31,9\r\n11/2/26, "12,345,678",0,9\r\n';
  const want = [["2026-11-01", "impressions", 1204], ["2026-11-01", "page_views", 31], ["2026-11-02", "impressions", 12345678], ["2026-11-02", "page_views", 0]];
  assert.deepEqual(days(csv), want);
  assert.deepEqual(parseMetrics(csv).columns.map((c) => c.key), ["impressions", "page_views", null]);
  assert.deepEqual(days(csv.replace(/"([\d,]+)"/g, "$1").replace(/(\d),(?=\d{3})/g, "$1·").replace(/,/g, "\t").replace(/·/g, ",")), want, "the same file with tabs");
});
test("dates", () => {
  for (const s of ["2026-12-08", "2026-12-8", "2026/12/08", "12/8/26", "12/08/2026", "8 Dec 2026", "December 8, 2026", "Dec 8 2026", "08.12.2026", "2026-12-08T00:00:00", "12/8/26, 12:00 AM"]) assert.equal(toDay(s), "2026-12-08", s);
  for (const s of ["", "Total", "2026-02-30", "13/13/26", "31 Feb 2026", "8 Dax 2026", "2026-12-01 to 2026-12-31", "17"]) assert.equal(toDay(s), null, s);
  assert.deepEqual(days("Date,Likes\n1/12/2026,1\n2/12/2026,2\n13/12/2026,3").map((d) => d[0]), ["2026-12-01", "2026-12-02", "2026-12-13"], "one day-first date settles the file");
});
test("counts", () => {
  for (const [s, n] of [["1,234", 1234], ["1.234", 1234], ["1 234", 1234], ["1\u00A0234", 1234], ["12,34,567", 1234567], ["0", 0], ["36.5", 36.5], ["2.3K", 2300], ["2,3k", 2300], ["1.25M", 1250000], ["12K", 12000]] as const) assert.equal(toCount(s), n, s);
  for (const s of ["", "-", "-5", "1,5", "12%", "n/a", "K", "-2K", "NaN", "1e9", "0x10"]) assert.equal(toCount(s), null, s);
});
test("values it can’t read are counted, not lost in silence", () => {
  const p = parseMetrics("Date,Likes,Views,Note\n2026-12-01,2.3K,n/a,hello\n2026-12-02,-5,-,\n2026-12-03,,7,");
  assert.deepEqual(p.values.map((v) => [v.key, v.value]), [["likes", 2300], ["views", 7]]); assert.equal(p.unread, 2);
});
test("headings with a line break, a gap or nothing in them", () => {
  const p = parseMetrics('Date,"Product\nPage  Views",,Likes\n2026-12-01,3,8,4');
  assert.deepEqual(p.columns.map((c) => [c.name, c.key]), [["Product Page Views", "page_views"], ["", null], ["Likes", "likes"]]);
  assert.deepEqual(days(",Likes\n2026-12-01,4"), [["2026-12-01", "likes", 4]]);
  assert.deepEqual(parseMetrics('Date,"Product\nPage Views",,Likes\n2026-12-01,3,8,4', [null, "saves", "views"]).values.map((v) => [v.key, v.value]), [["saves", 8], ["views", 4]], "the page can say what each column is");
});
test("semicolons, UTF-16, old line endings", () => {
  assert.deepEqual(days("Date;Views;Reach\n01.12.2026;1,234,567;5,678"), [["2026-12-01", "views", 1234567], ["2026-12-01", "reach", 5678]]);
  assert.deepEqual(days(new TextDecoder().decode(Buffer.from("\uFEFFDate\tLikes\n2026-12-01\t7", "utf16le"))), [["2026-12-01", "likes", 7]]);
  assert.deepEqual(days("Date,Likes\r2026-12-01,7\r2026-12-02,8"), [["2026-12-01", "likes", 7], ["2026-12-02", "likes", 8]]);
});
test("columns that mean different things are never mixed, and a day in parts adds up", () => {
  const p = parseMetrics("Date,Total Downloads,First-Time Downloads,Impressions,Impressions (Unique Devices)\n2026-12-01,20,15,100,60");
  assert.deepEqual(p.values.map((v) => [v.key, v.value]), [["downloads", 15], ["impressions", 100]]);
  assert.deepEqual(days("Date,Territory,Likes,Followers\n2026-12-01,US,3,50\n2026-12-01,IN,4,51"), [["2026-12-01", "likes", 7], ["2026-12-01", "followers", 51]]);
});
test("broken files give nothing or say what was skipped, and never throw", () => {
  for (const s of ["", "\n\n", "hello", '"', "PK\u0003\u0004\0\0", "<html><body>Sign in</body></html>", "Date,Likes\n"]) assert.deepEqual(parseMetrics(s).values, [], s);
  const p = parseMetrics("Date,Likes\n2026-12-01,3\nTotal,3\n2026-12-02,oops\n2026-12-03,4");
  assert.deepEqual([p.values.length, p.skipped], [2, 1]);
  assert.equal(parseMetrics('Date,Likes,Note\n2026-12-01,3,5" screen\n2026-12-02,4,"never closed\n2026-12-03,5,x').values.length, 3);
});
test("a sales report counts this app’s first downloads only", () => {
  const head = "Provider\tProduct Type Identifier\tUnits\tApple Identifier\tTitle";
  const rows = ["APPLE\t1F\t4\t679\tA, b", "APPLE\t1\t2\t679\t\"Q", "APPLE\t7F\t90\t679\tupdate", "APPLE\t1F\t50\t111\tother", "APPLE\tIA1\t3\t679\ttip"];
  assert.equal(parseSales([head, ...rows].join("\n"), "679"), 6);
  assert.equal(parseSales(head, "679"), 0);
  for (const s of ["", "<html>", "a\tb\n1\t2", head + "\nAPPLE\t1F\tmany\t679\tA"]) assert.throws(() => parseSales(s, "679"));
});
