import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parsePreferences, preferredView } from "../../extensions/image-carousel/prefs.ts";

const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const section = readme.slice(readme.indexOf("#### Image Carousel"), readme.indexOf("#### Session Delete"));

test("the README's example preferences file parses and its rules apply as described", () => {
  const block = /```json\n([\s\S]*?)\n```/.exec(section)?.[1];
  assert.ok(block, "the Image Carousel section holds a json example");
  const parsed = parsePreferences(block);
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.error);
  const view = preferredView(parsed.preferences, "/work/app/.playwright-mcp", "/home/me");
  assert.deepEqual(view, { query: "sort:name sort:newest group:prefix", layout: "grid", columns: 3, rows: 2 });
  assert.equal(preferredView(parsed.preferences, "/home/me/Pictures/trip", "/home/me").layout, "filmstrip");
});
