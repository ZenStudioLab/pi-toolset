import assert from "node:assert/strict";
import { test } from "node:test";
import type { LoadedPreferences } from "../../extensions/image-carousel/prefs.ts";
import { appliedViewText, carouselAnswer, preferenceSummary, viewDetails } from "../../extensions/image-carousel/result.ts";
import type { CarouselResult } from "../../extensions/image-carousel/types.ts";
import { mergeView } from "../../extensions/image-carousel/view.ts";

const loaded = (over: Partial<LoadedPreferences>): LoadedPreferences => ({ path: "/cfg/config.json", preferences: { folders: [] }, found: true, ...over });

test("the applied view text shows the three parts, the final query and ignored terms", () => {
  const applied = mergeView({ preferences: { query: "-debug sort:newest" }, agent: { query: "name:de colour:red" }, user: {} });
  const text = appliedViewText(applied);
  assert.match(text, /View query in effect: `-debug sort:newest name:de colour:red`/);
  assert.match(text, /- from preferences: `-debug sort:newest`/);
  assert.match(text, /- from the agent: `name:de colour:red`/);
  assert.match(text, /- from the user's keys: none/);
  assert.match(text, /Ignored terms \(not understood\): colour:red/);
  assert.match(text, /Opening layout \(preferences, then the agent\): spotlight \(default\)/);
  const grid = mergeView({ preferences: { layout: "grid", columns: 3, rows: 2 }, agent: {}, user: {} });
  assert.match(appliedViewText(grid), /Opening layout \(preferences, then the agent\): grid, 3 × 2/);
});

test("details carry the same three parts, the final query, ignored terms and layout choices", () => {
  const applied = mergeView({ preferences: { query: "sort:name" }, agent: { query: "zzz:1", layout: "grid", rows: 2 }, user: {} });
  assert.deepEqual(viewDetails(applied), {
    query: "sort:name zzz:1",
    fromPreferences: "sort:name",
    fromAgent: "zzz:1",
    fromUser: "",
    ignored: ["zzz:1"],
    layout: "grid",
    rows: 2,
  });
});

test("the description summary says there are no preferences, lists rules, or reports an ignored file", () => {
  assert.match(preferenceSummary(loaded({ found: false })), /no view preferences/);
  const some = preferenceSummary(
    loaded({ preferences: { default: { query: "sort:name" }, folders: [{ pattern: "**/.playwright-mcp", query: "group:prefix", layout: "grid" }] } }),
  );
  assert.match(some, /default view \(query `sort:name`\)/);
  assert.match(some, /`\*\*\/\.playwright-mcp` \(query `group:prefix`, layout grid\)/);
  assert.match(preferenceSummary(loaded({ found: false, notice: "Preferences file /x ignored: not valid JSON" })), /ignored: Preferences file \/x ignored/);
});

const A = "/shots/a.png";
const B = "/shots/b.png";
const C = "/shots/c.png";
const noMarks = { picked: [], rejected: [], selected: [], stars: {} };

function answer(result: CarouselResult, over: { listed?: number; shownPaths?: string[]; preferencesNotice?: string } = {}) {
  const final = mergeView({ preferences: {}, agent: { query: "sort:name" }, user: result.view ?? {} });
  return carouselAnswer({ listed: 3, shownPaths: [A, B, C], result, final, ...over });
}

test("the answer after culling lists the picked paths and the 4-star rating, and nothing for unmarked images", () => {
  const { content, details } = answer({ index: 1, layout: "grid", marks: { picked: [A, C], rejected: [], selected: [], stars: { [C]: 4 } } });
  const text = content[0]!.text;
  assert.match(text, /Showed 3 images; the user closed the carousel in the grid layout on \/shots\/b\.png \(2 of 3\)\./);
  assert.match(text, /Picked \(2\):\n- \/shots\/a\.png\n- \/shots\/c\.png/);
  assert.match(text, /Star ratings \(1\):\n- 4 stars: \/shots\/c\.png/);
  assert.doesNotMatch(text, /Rejected|Selected \(|Action chosen/);
  assert.match(text, /View query in effect: `sort:name`/);
  assert.deepEqual(details.picked, [A, C]);
  assert.deepEqual(details.rejected, []);
  assert.deepEqual(details.selected, []);
  assert.deepEqual(details.stars, { [C]: 4 });
  assert.equal("action" in details, false);
  assert.equal("image" in details, false);
});

test("with no marks the text lists none and the details hold empty mark fields", () => {
  const { content, details } = answer({ index: 0, layout: "spotlight" });
  assert.doesNotMatch(content[0]!.text, /Picked|Rejected|Selected|Star ratings/);
  assert.deepEqual({ picked: details.picked, rejected: details.rejected, selected: details.selected, stars: details.stars }, noMarks);
});

test("rejected and selected paths are listed under their own headings", () => {
  const text = answer({ index: 0, layout: "grid", marks: { picked: [], rejected: [B], selected: [A, C], stars: {} } }).content[0]!.text;
  assert.match(text, /Rejected \(1\):\n- \/shots\/b\.png/);
  assert.match(text, /Selected \(2\):\n- \/shots\/a\.png\n- \/shots\/c\.png/);
  assert.doesNotMatch(text, /Picked/);
});

test("a chosen action is reported with its image in the text and in the details", () => {
  const { content, details } = answer({ index: 2, layout: "grid", action: { name: "vary", label: "Make more like this" } });
  assert.match(content[0]!.text, /the user chose the action `vary`, which closed the carousel, in the grid layout on \/shots\/c\.png \(3 of 3\)\./);
  assert.match(content[0]!.text, /Action chosen: `vary` \(Make more like this\) on \/shots\/c\.png/);
  assert.equal(details.action, "vary");
  assert.equal(details.image, C);
  assert.equal(details.lastIndex, 2);
});

test("the answer names the image in the user's narrowed list and says the query narrowed it", () => {
  const { content, details } = answer({ index: 0, layout: "grid", paths: [B], view: { query: "b" }, marks: { picked: [B], rejected: [], selected: [], stars: {} } });
  assert.match(content[0]!.text, /on \/shots\/b\.png \(1 of 1\)\. The user's own query narrowed the view from 3 listed images\./);
  assert.deepEqual(details.paths, [B]);
  assert.equal(details.hidden, 2);
  assert.deepEqual(details.picked, [B]);
});

test("images the preferences or the agent hid are counted, and a preferences notice comes before the view", () => {
  const { content } = answer({ index: 0, layout: "spotlight" }, { listed: 5, preferencesNotice: "Preferences file /x ignored: not valid JSON" });
  assert.match(content[0]!.text, /2 of 5 listed images were hidden by the view\./);
  assert.ok(content[0]!.text.indexOf("Preferences file /x ignored") < content[0]!.text.indexOf("View query in effect"));
});
