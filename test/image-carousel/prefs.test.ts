import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import {
  commonParent,
  expandHome,
  fallbackGlob,
  loadPreferences,
  matchesPattern,
  mergeSettings,
  parsePreferences,
  preferencesPath,
  preferredView,
  savePreferences,
  shownFolder,
} from "../../extensions/image-carousel/prefs.ts";

const HOME = "/home/tester";
let config = "";
let file = "";

before(() => {
  config = mkdtempSync(join(tmpdir(), "carousel-prefs-"));
  file = join(config, "pi-image-carousel", "config.json");
});

after(() => rmSync(config, { recursive: true, force: true }));

const write = (text: string) => {
  mkdirSync(join(config, "pi-image-carousel"), { recursive: true });
  writeFileSync(file, text);
};

test("the path follows XDG_CONFIG_HOME and falls back to ~/.config", () => {
  assert.equal(preferencesPath({ XDG_CONFIG_HOME: "/xdg" }, HOME), "/xdg/pi-image-carousel/config.json");
  assert.equal(preferencesPath({ XDG_CONFIG_HOME: "  " }, HOME), `${HOME}/.config/pi-image-carousel/config.json`);
  assert.equal(preferencesPath({}, HOME), `${HOME}/.config/pi-image-carousel/config.json`);
});

test("a missing file means no preferences and no notice", () => {
  const loaded = loadPreferences(join(config, "absent", "config.json"));
  assert.deepEqual(loaded.preferences, { folders: [] });
  assert.equal(loaded.found, false);
  assert.equal(loaded.notice, undefined);
});

test("a broken file is ignored with a one-line notice", () => {
  write("{ not json");
  const loaded = loadPreferences(file);
  assert.deepEqual(loaded.preferences, { folders: [] });
  assert.match(loaded.notice ?? "", /ignored: not valid JSON/);
  assert.ok(!(loaded.notice ?? "").includes("\n"));
});

test("invalid shapes make the whole file invalid with a reason", () => {
  for (const [text, reason] of [
    ["[]", /top level/],
    [JSON.stringify({ default: { layout: "carousel" } }), /default\.layout/],
    [JSON.stringify({ default: { columns: 13 } }), /default\.columns/],
    [JSON.stringify({ default: { query: 5 } }), /default\.query/],
    [JSON.stringify({ folders: {} }), /folders/],
    [JSON.stringify({ folders: [{ query: "sort:name" }] }), /folders\[0\]\.pattern/],
  ] as const) {
    const parsed = parsePreferences(text);
    assert.ok(!parsed.ok, text);
    assert.match(parsed.error, reason);
  }
});

test("a valid file loads its default and folder rules, keeping unknown keys out of the view", () => {
  write(JSON.stringify({ note: "mine", default: { query: "sort:name", extra: 1 }, folders: [{ pattern: "**/.playwright-mcp", query: "sort:newest", layout: "grid", columns: 3, rows: 2 }] }));
  const loaded = loadPreferences(file);
  assert.equal(loaded.found, true);
  assert.equal(loaded.notice, undefined);
  assert.deepEqual(loaded.preferences, { default: { query: "sort:name" }, folders: [{ pattern: "**/.playwright-mcp", query: "sort:newest", layout: "grid", columns: 3, rows: 2 }] });
});

test("the rule with the longest matching pattern applies on top of the default, with ~ expanded", () => {
  const preferences = {
    default: { query: "sort:name", layout: "spotlight" as const },
    folders: [
      { pattern: "**/.playwright-mcp", query: "sort:newest group:prefix", layout: "grid" as const },
      { pattern: "~/work/*/.playwright-mcp", columns: 2, rows: 2 },
      { pattern: "~/other/*", layout: "sidebar" as const },
    ],
  };
  assert.deepEqual(preferredView(preferences, `${HOME}/work/app/.playwright-mcp`, HOME), { query: "sort:name", layout: "spotlight", columns: 2, rows: 2 });
  assert.deepEqual(preferredView(preferences, "/work/app/.playwright-mcp", HOME), { query: "sort:name sort:newest group:prefix", layout: "grid" });
  assert.deepEqual(preferredView(preferences, "/elsewhere", HOME), { query: "sort:name", layout: "spotlight" });
  assert.deepEqual(preferredView({ folders: [] }, "/x", HOME), {});
});

test("merging settings adds queries and lets later layout, columns and rows win", () => {
  assert.deepEqual(mergeSettings({ query: "a", layout: "grid", columns: 2 }, {}, { query: " b ", columns: 3 }), { query: "a b", layout: "grid", columns: 3 });
});

test("the shown folder is the folder, or the deepest common parent of the images", () => {
  assert.equal(shownFolder({ folder: "shots", cwd: "/work" }), "/work/shots");
  assert.equal(shownFolder({ cwd: "/work" }), "/work");
  assert.equal(shownFolder({ images: ["/a/b/one.png", "/a/b/c/two.png"], cwd: "/work" }), "/a/b");
  assert.equal(shownFolder({ images: ["x/one.png", "y/two.png"], cwd: "/work" }), "/work");
  assert.equal(commonParent(["/a/one.png", "/b/two.png"]), "/");
  assert.equal(commonParent(["/a/b/one.png"]), "/a/b");
});

test("patterns match as globs, and the fallback matcher agrees on * and **", () => {
  assert.equal(expandHome("~/x", HOME), `${HOME}/x`);
  assert.equal(expandHome("~x", HOME), "~x");
  const cases: [string, string, boolean][] = [
    ["/work/app/.playwright-mcp", "**/.playwright-mcp", true],
    [`${HOME}/Documents/gen-a`, `${HOME}/Documents/gen-*`, true],
    [`${HOME}/Documents/gen-a/sub`, `${HOME}/Documents/gen-*`, false],
    ["/a/b/c", "/a/**", true],
    ["/a/bc", "/a/?", false],
  ];
  for (const [target, pattern, expected] of cases) {
    assert.equal(matchesPattern(target, pattern), expected, `${target} ~ ${pattern}`);
    assert.equal(fallbackGlob(pattern).test(target), expected, `fallback ${target} ~ ${pattern}`);
  }
});

test("saving creates the file, replaces a rule with the same pattern and keeps everything else", () => {
  rmSync(join(config, "pi-image-carousel"), { recursive: true, force: true });
  savePreferences(file, { pattern: "/shots" }, { query: "sort:newest", layout: "grid" });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { folders: [{ pattern: "/shots", query: "sort:newest", layout: "grid" }] });

  write(JSON.stringify({ note: "mine", default: { query: "sort:name", keep: true }, folders: [{ pattern: "/a", layout: "grid", extra: 1 }, { pattern: "/shots", query: "old", columns: 4 }] }));
  savePreferences(file, { pattern: "/shots" }, { query: "sort:newest", layout: "grid" });
  savePreferences(file, { pattern: "/new" }, { rows: 3 });
  savePreferences(file, { default: true }, { query: "group:day" });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
    note: "mine",
    default: { keep: true, query: "group:day" },
    folders: [{ pattern: "/a", layout: "grid", extra: 1 }, { pattern: "/shots", query: "sort:newest", layout: "grid" }, { pattern: "/new", rows: 3 }],
  });
  assert.deepEqual(readdirSync(join(config, "pi-image-carousel")), ["config.json"], "no temporary file is left behind");
});

test("saving refuses to overwrite a file that is not valid JSON", () => {
  write("{ broken");
  assert.throws(() => savePreferences(file, { default: true }, { query: "x" }), /not valid JSON/);
  assert.equal(readFileSync(file, "utf8"), "{ broken");
  assert.ok(existsSync(file));
});
