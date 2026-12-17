import assert from "node:assert/strict";
import { test } from "node:test";
import type { LoadedPreferences } from "../../extensions/image-carousel/prefs.ts";
import { appliedViewText, preferenceSummary, viewDetails } from "../../extensions/image-carousel/result.ts";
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
