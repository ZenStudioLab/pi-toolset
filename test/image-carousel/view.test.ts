import assert from "node:assert/strict";
import { test } from "node:test";
import { gridPage, gridRows, moveInGrid } from "../../extensions/image-carousel/layout.ts";
import type { ImageEntry } from "../../extensions/image-carousel/query.ts";
import { buildView, mergeView, NO_IMAGES_MATCH, sectionOf } from "../../extensions/image-carousel/view.ts";

const NOW = new Date(2026, 11, 17, 12, 0, 0).getTime();
const HOUR = 3_600_000;
const entry = (name: string, ageMs = HOUR): ImageEntry => ({ path: `/shots/${name}`, mtimeMs: NOW - ageMs, size: 100 });
const FILES = [entry("a-de-top.png"), entry("a-de-bottom.png"), entry("a-fr-top.png"), entry("b-de-top.png", 5 * HOUR), entry("b-fr-top.png", 6 * HOUR)];
const view = (query: string) => mergeView({ preferences: {}, agent: { query }, user: {} });

test("the selected image stays selected when it is still shown, otherwise the first is selected", () => {
  const kept = buildView(FILES, view("de sort:name"), { selectedPath: "/shots/b-de-top.png", now: NOW });
  assert.deepEqual(kept?.paths, ["/shots/a-de-bottom.png", "/shots/a-de-top.png", "/shots/b-de-top.png"]);
  assert.equal(kept?.index, 2);
  const gone = buildView(FILES, view("fr"), { selectedPath: "/shots/b-de-top.png", now: NOW });
  assert.equal(gone?.index, 0);
  assert.equal(buildView(FILES, view(""), { now: NOW })?.index, 0);
});

test("a query that keeps no images builds no view, so the caller keeps the previous one", () => {
  assert.equal(buildView(FILES, view("nothing-like-this"), { now: NOW }), undefined);
  assert.equal(NO_IMAGES_MATCH, "No images match");
});

test("sections come from the group term, in first-image order, with their start indexes", () => {
  const shown = buildView(FILES, view("group:prefix"), { now: NOW })!;
  assert.deepEqual(shown.sections.map((s) => [s.title, s.start, s.count]), [["a-de", 0, 2], ["a-fr", 2, 1], ["b-de", 3, 1], ["b-fr", 4, 1]]);
  assert.deepEqual(shown.sectionStarts, [0, 2, 3, 4]);
  assert.equal(sectionOf(shown, 1)?.title, "a-de");
  assert.equal(sectionOf(shown, 4)?.title, "b-fr");
  assert.deepEqual(buildView(FILES, view("group:none"), { now: NOW })!.sections, []);
});

test("merging keeps every source's filters, lets later sort and group win and reports ignored terms", () => {
  const applied = mergeView({ preferences: { query: "sort:newest group:prefix", layout: "grid" }, agent: { query: "name:de colour:red", columns: 3 }, user: { query: "group:day" } });
  assert.equal(applied.queryText, "sort:newest group:prefix name:de colour:red group:day");
  assert.equal(applied.query.sort, "newest");
  assert.equal(applied.query.group, "day");
  assert.deepEqual(applied.parts, { preferences: "sort:newest group:prefix", agent: "name:de colour:red", user: "group:day" });
  assert.deepEqual(applied.ignored, ["colour:red"]);
  assert.equal(applied.layout, "grid");
  assert.equal(applied.columns, 3);
});

test("grid rows start at section breaks and never mix sections", () => {
  // sections of 5, 1 and 3 images in a 3-column grid
  const rows = gridRows(9, 3, [0, 5, 6]);
  assert.deepEqual(rows.map((r) => [r.start, r.length, r.section]), [[0, 3, 0], [3, 2, undefined], [5, 1, 1], [6, 3, 2]]);
  assert.deepEqual(gridRows(7, 3).map((r) => [r.start, r.length]), [[0, 3], [3, 3], [6, 1]]);
});

test("grid pages and vertical moves follow the sectioned rows", () => {
  const starts = [0, 5, 6];
  const rows = gridRows(9, 3, starts);
  const page = gridPage(rows, 5, 2);
  assert.deepEqual([page.page, page.pages, page.rows.map((r) => r.start)], [1, 2, [5, 6]]);
  assert.equal(moveInGrid(4, 9, 3, "down", starts), 5);
  assert.equal(moveInGrid(5, 9, 3, "down", starts), 6);
  assert.equal(moveInGrid(8, 9, 3, "up", starts), 5);
  assert.equal(moveInGrid(1, 9, 3, "up", starts), 1);
});
