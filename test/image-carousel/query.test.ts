import assert from "node:assert/strict";
import { test } from "node:test";
import { applyQuery, mergeQueries, parseQuery, type ImageEntry, type MarkLookup } from "../../extensions/image-carousel/query.ts";

const NOW = new Date(2026, 11, 17, 12, 0, 0).getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const entry = (name: string, ageMs: number, size = 100, caption?: string): ImageEntry => ({ path: `/shots/${name}`, mtimeMs: NOW - ageMs, size, ...(caption ? { caption } : {}) });
const names = (entries: ImageEntry[]) => entries.map((e) => e.path.split("/").pop());
const run = (text: string, entries: ImageEntry[], marks?: MarkLookup) => applyQuery(entries, parseQuery(text), { now: NOW, marks });

const FILES = [entry("fix56d-de-top.png", 1 * HOUR), entry("fix56d-debug.png", 1 * HOUR), entry("fix56d-fr-top.png", 5 * HOUR), entry("other.png", 30 * 60_000)];

test("the combined query from the spec keeps, drops and sorts newest first", () => {
  assert.deepEqual(names(run("fix56d -debug after:2h sort:newest", FILES).entries), ["fix56d-de-top.png"]);
  assert.deepEqual(names(run("png sort:newest", FILES).entries), ["other.png", "fix56d-de-top.png", "fix56d-debug.png", "fix56d-fr-top.png"]);
});

test("plain words and name: keep names containing the text, without regard to case", () => {
  assert.deepEqual(names(run("FIX56D-DE", FILES).entries), ["fix56d-de-top.png", "fix56d-debug.png"]);
  assert.deepEqual(names(run("name:OTHER", FILES).entries), ["other.png"]);
});

test("several keep terms must all match, and -word or -name: drops", () => {
  assert.deepEqual(names(run("fix56d top", FILES).entries), ["fix56d-de-top.png", "fix56d-fr-top.png"]);
  assert.deepEqual(names(run("-name:fix56d", FILES).entries), ["other.png"]);
  assert.deepEqual(names(run("-top", FILES).entries), ["fix56d-debug.png", "other.png"]);
});

test("after and before accept ages and local dates", () => {
  assert.deepEqual(names(run("after:2h", FILES).entries), ["fix56d-de-top.png", "fix56d-debug.png", "other.png"]);
  assert.deepEqual(names(run("before:2h", FILES).entries), ["fix56d-fr-top.png"]);
  assert.deepEqual(names(run("after:45m", FILES).entries), ["other.png"]);
  const dated = [entry("old.png", 3 * DAY), entry("new.png", 1 * HOUR)];
  assert.deepEqual(names(run("after:2026-12-15", dated).entries), ["new.png"]);
  assert.deepEqual(names(run("before:2026-12-15", dated).entries), ["old.png"]);
  assert.deepEqual(names(run("after:1d", dated).entries), ["new.png"]);
});

test("sort orders by name with numbers as numbers, newest, oldest and size", () => {
  const files = [entry("img10.png", 1 * HOUR, 5), entry("img2.png", 3 * HOUR, 50), entry("a.png", 2 * HOUR, 20)];
  assert.deepEqual(names(run("sort:name", files).entries), ["a.png", "img2.png", "img10.png"]);
  assert.deepEqual(names(run("sort:newest", files).entries), ["img10.png", "a.png", "img2.png"]);
  assert.deepEqual(names(run("sort:oldest", files).entries), ["img2.png", "a.png", "img10.png"]);
  assert.deepEqual(names(run("sort:size", files).entries), ["img2.png", "a.png", "img10.png"]);
  assert.deepEqual(names(run("", files).entries), ["img10.png", "img2.png", "a.png"], "no sort term keeps the given order");
});

test("a later sort or group term replaces an earlier one, also across merged queries", () => {
  assert.equal(parseQuery("sort:name sort:size").sort, "size");
  assert.equal(parseQuery("group:day group:none").group, "none");
  const merged = mergeQueries([parseQuery("sort:newest group:prefix fix"), parseQuery("sort:oldest de")]);
  assert.equal(merged.sort, "oldest");
  assert.equal(merged.group, "prefix");
  assert.deepEqual(merged.keep.map((t) => (t.kind === "name" ? t.text : "")), ["fix", "de"]);
});

test("group:prefix names sections by the shared part and keeps first-image order", () => {
  const files = [entry("fix56d-de-top.png", 0), entry("fix56d-fr-top.png", 0), entry("fix56d-de-bottom.png", 0), entry("solo.png", 0)];
  const out = run("group:prefix", files);
  assert.deepEqual(out.sections, [
    { title: "fix56d-de", start: 0, count: 2 },
    { title: "fix56d-fr", start: 2, count: 1 },
    { title: "solo", start: 3, count: 1 },
  ]);
  assert.deepEqual(names(out.entries), ["fix56d-de-top.png", "fix56d-de-bottom.png", "fix56d-fr-top.png", "solo.png"]);
  assert.deepEqual(run("group:prefix", [entry("a_b_c.png", 0), entry("a_b_d.png", 0)]).sections, [{ title: "a_b", start: 0, count: 2 }]);
});

test("group:day, group:folder and group:caption build sections; group:none has none", () => {
  const files = [entry("a.png", 0, 1, "before"), { path: "/other/b.png", mtimeMs: NOW - 2 * DAY, size: 1 }, entry("c.png", 0)];
  assert.deepEqual(run("group:day", files).sections.map((s) => s.title), ["2026-12-17", "2026-12-15"]);
  assert.deepEqual(run("group:folder", files).sections.map((s) => s.title), ["/shots", "/other"]);
  assert.deepEqual(run("group:caption", files).sections.map((s) => s.title), ["before", "no caption"]);
  assert.deepEqual(run("group:prefix group:none", files).sections, []);
});

test("mark terms use the marks of this carousel; without marks they keep nothing", () => {
  const marks: MarkLookup = {
    isPicked: (p) => p.endsWith("a.png"),
    isRejected: (p) => p.endsWith("b.png"),
    isSelected: (p) => p.endsWith("c.png"),
    stars: (p) => (p.endsWith("a.png") ? 4 : p.endsWith("b.png") ? 2 : 0),
  };
  const files = [entry("a.png", 0), entry("b.png", 0), entry("c.png", 0)];
  assert.deepEqual(names(run("picked", files, marks).entries), ["a.png"]);
  assert.deepEqual(names(run("rejected", files, marks).entries), ["b.png"]);
  assert.deepEqual(names(run("selected", files, marks).entries), ["c.png"]);
  assert.deepEqual(names(run("stars>=2", files, marks).entries), ["a.png", "b.png"]);
  assert.deepEqual(names(run("stars=2", files, marks).entries), ["b.png"]);
  assert.deepEqual(names(run("stars=0", files, marks).entries), ["c.png"]);
  assert.deepEqual(run("picked", files).entries, []);
});

test("unknown or malformed terms are ignored and reported, and the rest still applies", () => {
  const query = parseQuery("sort:newest colour:red sort:bogus after:yesterday after:2026-13-45 stars>=9 stars>=x group: name: - -sort:name fix");
  assert.equal(query.sort, "newest");
  assert.deepEqual(query.ignored, ["colour:red", "sort:bogus", "after:yesterday", "after:2026-13-45", "stars>=9", "stars>=x", "group:", "name:", "-", "-sort:name"]);
  assert.deepEqual(names(applyQuery(FILES, query, { now: NOW }).entries), ["fix56d-de-top.png", "fix56d-debug.png", "fix56d-fr-top.png"]);
  assert.deepEqual(parseQuery("").ignored, []);
});
