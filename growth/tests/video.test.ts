import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { lint } from "../shared/facts.ts";
import { Content } from "../shared/schema.ts";
import { film, filled, numberOf } from "../web/src/video/film.ts";
import { RATE, soundtrack } from "../web/src/video/sound.ts";

const made = (JSON.parse(readFileSync(new URL("../seed/content-1.json", import.meta.url), "utf8")) as { id: string }[]).map((x) => ({ id: x.id, ...Content.parse(x) })).filter((c) => c.video);

test("the number is right for the day a video goes out, and moves with it", () => {
  const c = made.find((x) => x.id === "c-tell-the-usual")!;
  assert.equal(numberOf(c), (Date.UTC(2027, 0, 10) - Date.UTC(2007, 0, 9)) / 864e5);
  assert.equal(numberOf({ ...c, scheduled_for: "2027-01-11" }), numberOf(c) + 1);
  assert.equal(filled(c, "{n} days"), "7,306 days");
});
test("every ready-made video shows one number, ends on the app and is a sensible length", () => {
  assert.equal(made.length, 14);
  for (const c of made) {
    const f = film(c), is = (a: string) => f.scenes.filter((s) => s.act === a).length;
    assert.equal(is("count"), 1, c.title); assert.equal(f.scenes.at(-1)!.act, "app", c.title); assert.match(f.scenes.at(-1)!.say, /Sinced app/);
    assert.ok(f.total >= 12 && f.total <= 18, `${c.title} is ${f.total}s`);
    assert.doesNotMatch(JSON.stringify(c), /FILL IN/); assert.deepEqual(lint([c.hook, ...c.beats.map((b) => b.say), c.caption, c.cta].join("\n")), [], c.title);
    assert.ok(!/\{n\}/.test(c.hook + c.caption + c.cta));
    // The format test only works if guesses wait and the others open with the number
    if (c.id.startsWith("c-guess")) assert.equal(is("wait"), 1); if (c.id.startsWith("c-tell")) assert.equal(f.scenes[0]!.act, "count");
  }
});
test("a script with no times or ending still makes a film", () => {
  const c = { ...made[0]!, beats: [{ label: "", say: "One two three", show: "", act: "" as const }] }, f = film(c);
  assert.equal(f.scenes.length, 2); assert.equal(f.scenes[1]!.act, "app"); assert.ok(f.total > 3 && Number.isFinite(f.total));
});
test("the sound lasts as long as the film and never clips", () => {
  const f = film(made[0]!), s = soundtrack(f); let top = 0; for (const x of s) top = Math.max(top, Math.abs(x));
  assert.equal(s.length, Math.ceil(f.total * RATE)); assert.ok(top > 0.3 && top <= 0.71);
});
