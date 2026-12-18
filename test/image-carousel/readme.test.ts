import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { keyAction, LAYOUT_LETTERS, type KeyState } from "../../extensions/image-carousel/keys.ts";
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

const keysSource = readFileSync(new URL("../../extensions/image-carousel/keys.ts", import.meta.url), "utf8");

/** What a README key name sends, and the text of keys.ts that must handle it. */
const KEY_NAMES: Record<string, { input: string; source: string }> = {
  "←": { input: "\x1b[D", source: "Key.left" },
  "→": { input: "\x1b[C", source: "Key.right" },
  "↑": { input: "\x1b[A", source: "Key.up" },
  "↓": { input: "\x1b[B", source: "Key.down" },
  Home: { input: "\x1b[H", source: "Key.home" },
  End: { input: "\x1b[F", source: "Key.end" },
  PgUp: { input: "\x1b[5~", source: "Key.pageUp" },
  PgDn: { input: "\x1b[6~", source: "Key.pageDown" },
  Tab: { input: "\t", source: "Key.tab" },
  "Shift+Tab": { input: "\x1b[Z", source: 'Key.shift("tab")' },
  Space: { input: " ", source: '" "' },
  Enter: { input: "\r", source: "Key.enter" },
  Esc: { input: "\x1b", source: "Key.escape" },
};

const gridWithActions: KeyState = { layout: "grid", actions: true, layoutPicker: false, zoomed: false, swiping: false };
const letterPicker: KeyState = { layout: "spotlight", actions: false, layoutPicker: true, zoomed: false, swiping: false };
const spotlight: KeyState = { ...letterPicker, layoutPicker: false };
const compare: KeyState = { ...spotlight, layout: "compare" };

/** The key names in the first column of the README's Keys table; `1`-`5` expands to its digits. */
function listedKeys(): string[] {
  const table = section.slice(section.indexOf("**Keys.**"), section.indexOf("**Marks.**"));
  const rows = table.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| Keys") && !line.startsWith("| ---"));
  return rows.flatMap((row) => {
    const first = row.split(" | ")[0]!.slice(2).replace(/`(\d)`-`(\d)`/g, (_, from: string, to: string) => Array.from({ length: Number(to) - Number(from) + 1 }, (__, i) => `\`${Number(from) + i}\``).join(" "));
    return [...first.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
  });
}

test("every key the README's Keys table lists is handled in keys.ts", () => {
  const keys = listedKeys();
  assert.ok(keys.length >= 30, `found only ${keys.length} keys in the README table`);
  for (const key of keys) {
    const known = KEY_NAMES[key];
    assert.ok(known || key.length === 1, `the README lists ${key}, which this test cannot send`);
    const input = known?.input ?? key;
    assert.ok(keysSource.includes(known?.source ?? `"${key}"`) || /^[0-5]$/.test(key), `${key} does not appear in keys.ts`);
    const handled = [gridWithActions, letterPicker, { ...gridWithActions, actions: false }, spotlight, compare].some((state) => keyAction(input, state));
    assert.ok(handled, `keyAction ignores ${key}`);
  }
});

test("the README says 1-4 no longer switch layouts and Enter no longer closes outside the grid", () => {
  assert.match(section, /`1`-`4` no longer switch layouts/);
  assert.match(section, /`Enter` no longer closes the carousel outside the grid/);
});

test("the README lists every layout with its letter from keys.ts, in the same order", () => {
  const row = section.split("\n").find((line) => line.includes("`v` then"));
  assert.ok(row, "the Keys table has a layout row");
  assert.ok(row.includes(Object.values(LAYOUT_LETTERS).map((letter) => `\`${letter}\``).join("/")), row);
  for (const layout of Object.keys(LAYOUT_LETTERS)) assert.match(section, new RegExp(`^- \`${layout}\`:`, "m"), `${layout} is described in the layout list`);
});

test("the keys the README gives for zoom, swipe, info, open, copy and leaving them do those things in keys.ts", () => {
  assert.match(section, /\| `z` \| spotlight, filmstrip, sidebar: zoom/);
  assert.match(section, /\| `w` \| compare: swipe/);
  assert.match(section, /\| `i` \| show or hide the info line/);
  assert.match(section, /\| `o`, `y` \| open .* copy/);
  assert.deepEqual(keyAction("z", spotlight), { type: "zoom" });
  assert.deepEqual(keyAction("w", compare), { type: "swipe" });
  assert.deepEqual(keyAction("i", spotlight), { type: "info" });
  assert.deepEqual(keyAction("o", spotlight), { type: "open" });
  assert.deepEqual(keyAction("y", spotlight), { type: "copy" });
  assert.deepEqual(keyAction("\x1b", { ...spotlight, zoomed: true }), { type: "leave" });
  assert.deepEqual(keyAction("q", { ...compare, swiping: true }), { type: "leave" });
  assert.deepEqual(keyAction("\x1b[C", { ...spotlight, zoomed: true }), { type: "pan", direction: "right" });
  assert.deepEqual(keyAction("\x1b[C", { ...compare, swiping: true }), { type: "divider", step: 1 });
});

test("the README documents the pairs parameter that the tool schema has, and the compare layout value", () => {
  const indexSource = readFileSync(new URL("../../extensions/image-carousel/index.ts", import.meta.url), "utf8");
  assert.match(indexSource, /pairs: Type\.Optional\(/);
  assert.match(section, /`pairs`/);
  assert.match(section, /`layout: "compare"`/);
  assert.match(section, /OSC 52/);
});
