import assert from "node:assert/strict";
import { test } from "node:test";
import { isSummaryEmpty, markBadge, Marks, markTotals } from "../../extensions/image-carousel/marks.ts";
import { applyQuery, parseQuery, usesMarks, type ImageEntry } from "../../extensions/image-carousel/query.ts";

const ORDER = ["/s/1.png", "/s/2.png", "/s/3.png", "/s/4.png", "/s/5.png"];
const entries: ImageEntry[] = ORDER.map((path) => ({ path, mtimeMs: 0, size: 1 }));
const shown = (query: string, marks: Marks, keepPath?: string) => applyQuery(entries, parseQuery(query), { marks, keepPath }).entries.map((e) => e.path.slice(3, 4));

test("pick and reject exclude each other: p on 2, x on 5 and p on 5 leaves 2 and 5 picked and none rejected", () => {
  const marks = new Marks();
  marks.togglePicked(ORDER[1]!);
  marks.toggleRejected(ORDER[4]!);
  assert.deepEqual(marks.summary(ORDER).rejected, [ORDER[4]]);
  marks.togglePicked(ORDER[4]!);
  assert.deepEqual(marks.summary(ORDER), { picked: [ORDER[1], ORDER[4]], rejected: [], selected: [], stars: {} });
});

test("rejecting a picked image takes its pick away, and toggling again clears it", () => {
  const marks = new Marks();
  marks.togglePicked(ORDER[0]!);
  marks.toggleRejected(ORDER[0]!);
  assert.equal(marks.isPicked(ORDER[0]!), false);
  assert.equal(marks.isRejected(ORDER[0]!), true);
  marks.toggleRejected(ORDER[0]!);
  assert.equal(marks.isRejected(ORDER[0]!), false);
});

test("stars run from 1 to 5, 0 clears, and values are kept apart from picks", () => {
  const marks = new Marks();
  marks.setStars(ORDER[0]!, 4);
  marks.togglePicked(ORDER[0]!);
  assert.equal(marks.stars(ORDER[0]!), 4);
  marks.setStars(ORDER[0]!, 9);
  assert.equal(marks.stars(ORDER[0]!), 5);
  marks.setStars(ORDER[0]!, 0);
  assert.equal(marks.stars(ORDER[0]!), 0);
  assert.equal(marks.isPicked(ORDER[0]!), true);
});

test("the summary lists only marked images, in the opened order, and the empty summary is recognised", () => {
  const marks = new Marks();
  assert.ok(isSummaryEmpty(marks.summary(ORDER)));
  marks.toggleSelected(ORDER[3]!);
  marks.togglePicked(ORDER[2]!);
  marks.togglePicked(ORDER[0]!);
  marks.setStars(ORDER[3]!, 2);
  const summary = marks.summary(ORDER);
  assert.deepEqual(summary, { picked: [ORDER[0], ORDER[2]], rejected: [], selected: [ORDER[3]], stars: { [ORDER[3]!]: 2 } });
  assert.equal(Object.keys(summary.stars).length, 1, "unrated images are not in the star ratings");
  assert.ok(!isSummaryEmpty(summary));
});

test("badges and totals show the marks in a fixed order", () => {
  const marks = new Marks();
  marks.togglePicked(ORDER[0]!);
  marks.setStars(ORDER[0]!, 4);
  marks.toggleSelected(ORDER[0]!);
  marks.toggleRejected(ORDER[1]!);
  assert.equal(markBadge(marks, ORDER[0]!), "✓ ★4 ◆");
  assert.equal(markBadge(marks, ORDER[1]!), "✗");
  assert.equal(markBadge(marks, ORDER[2]!), "");
  assert.equal(markTotals(marks.counts()), "✓1 ✗1 ★1 ◆1");
  assert.equal(markTotals(new Marks().counts()), "");
});

test("mark filter terms read the live marks: picked, rejected, selected and stars", () => {
  const marks = new Marks();
  assert.deepEqual(shown("picked", marks), []);
  marks.togglePicked(ORDER[1]!);
  marks.toggleRejected(ORDER[4]!);
  marks.setStars(ORDER[2]!, 4);
  marks.setStars(ORDER[3]!, 2);
  marks.toggleSelected(ORDER[0]!);
  assert.deepEqual(shown("picked", marks), ["2"]);
  assert.deepEqual(shown("rejected", marks), ["5"]);
  assert.deepEqual(shown("selected", marks), ["1"]);
  assert.deepEqual(shown("stars>=2", marks), ["3", "4"]);
  assert.deepEqual(shown("stars=2", marks), ["4"]);
  assert.deepEqual(shown("stars>=3 picked", marks), []);
  assert.deepEqual(shown("-2", marks), ["1", "3", "4", "5"]);
});

test("a kept path stays shown under a mark filter that would drop it, and usesMarks spots mark terms", () => {
  const marks = new Marks();
  assert.deepEqual(shown("picked", marks, ORDER[2]), ["3"]);
  assert.ok(usesMarks(parseQuery("picked")));
  assert.ok(usesMarks(parseQuery("name:a stars>=3")));
  assert.ok(!usesMarks(parseQuery("name:a sort:newest")));
});
