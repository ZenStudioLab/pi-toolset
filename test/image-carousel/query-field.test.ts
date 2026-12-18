import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, afterEach, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities, visibleWidth } from "@earendil-works/pi-tui";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { describeImages } from "../../extensions/image-carousel/images.ts";
import type { Layout } from "../../extensions/image-carousel/layout.ts";
import { preferencesPath } from "../../extensions/image-carousel/prefs.ts";
import { buildView, mergeView } from "../../extensions/image-carousel/view.ts";
import { imageHeaders, plainTheme as theme, png, withoutImages } from "./helpers.ts";

const NAMES = ["shot-de-bottom", "shot-de-top", "shot-fr-top", "shot-it-top"];
const OTHER_RULES = { default: { query: "sort:name" }, folders: [{ pattern: "**/elsewhere", layout: "filmstrip", note: "kept" }] };

let folder = "";
let configHome = "";
let paths: string[] = [];
const savedConfigHome = process.env.XDG_CONFIG_HOME;

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-query-"));
  configHome = join(folder, "config");
  process.env.XDG_CONFIG_HOME = configHome;
  paths = NAMES.map((name) => {
    const path = join(folder, `${name}.png`);
    writeFileSync(path, png(32, 16));
    return path;
  });
});

afterEach(() => rmSync(configHome, { recursive: true, force: true }));

after(() => {
  resetCapabilitiesCache();
  if (savedConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
  else process.env.XDG_CONFIG_HOME = savedConfigHome;
  rmSync(folder, { recursive: true, force: true });
});

test("typing in the / field narrows the list on Enter and keeps the selected image", () => {
  const view = carousel();
  view.handleInput("l");
  view.handleInput("l");
  assert.match(header(view), /shot-fr-top\.png.*3 \/ 4/);
  type(view, "/top\r");
  assert.match(header(view), /shot-fr-top\.png.*2 \/ 3/);
});

test("the field is drawn inside the carousel and starts with the user's own query", () => {
  const view = carousel();
  type(view, "/top");
  assert.ok(view.render(100).some((line) => line.startsWith("/ top")));
  type(view, "\r");
  type(view, "/");
  assert.ok(view.render(100).some((line) => line.startsWith("/ top")), "the applied query is prefilled");
});

test("a query that keeps no image shows No images match and keeps the previous view", () => {
  const view = carousel();
  type(view, "/zzz\r");
  const lines = view.render(100);
  assert.ok(lines.some((line) => line.includes("No images match")));
  assert.match(lines[0]!, /1 \/ 4/);
  type(view, "\x1b");
  assert.ok(!view.render(100).some((line) => line.includes("No images match")));
});

test("Escape in the field cancels without a change and does not close the carousel", () => {
  let result: CarouselResult | undefined;
  const view = carousel("spotlight", (r) => (result = r));
  type(view, "/top\x1b");
  assert.equal(result, undefined);
  assert.match(header(view), /1 \/ 4/);
  type(view, "\x1b");
  assert.deepEqual(result, { index: 0, layout: "spotlight" });
});

test("the result carries the user's query, layout and the narrowed list", () => {
  let result: CarouselResult | undefined;
  const view = carousel("grid", (r) => (result = r));
  type(view, "/-de\r\x1b");
  assert.deepEqual(result?.view, { query: "-de" });
  assert.deepEqual(result?.paths, [paths[2], paths[3]]);
  assert.equal(result?.index, 0);
});

test("S saves the current view as a rule for the folder and keeps the other rules", () => {
  const file = preferencesPath();
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(OTHER_RULES));
  const view = carousel();
  type(view, "/top\rvgS");
  assert.ok(view.render(100).some((line) => line.includes("this folder")));
  type(view, "f");
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.folders, [...OTHER_RULES.folders, { pattern: folder, query: "top", layout: "grid" }]);
  assert.deepEqual(saved.default, OTHER_RULES.default);
  assert.ok(view.render(100).some((line) => line.includes(`Saved for ${folder}`)));
});

test("S then d saves the default, and Escape saves nothing", () => {
  const file = preferencesPath();
  const view = carousel();
  type(view, "S\x1b");
  assert.ok(!existsSync(file));
  type(view, "Sd");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { default: { layout: "spotlight" } });
});

test("a carousel opened from an image list offers only the default", () => {
  const view = carousel("spotlight", () => {}, null);
  type(view, "S");
  const lines = view.render(100);
  assert.ok(lines.some((line) => line.includes("the default for every folder")));
  assert.ok(!lines.some((line) => line.includes("this folder")));
  type(view, "f");
  assert.ok(!existsSync(preferencesPath()));
});

for (const layout of ["grid", "filmstrip"] as Layout[]) {
  for (const width of [80, 160]) {
    test(`${layout} sections at ${width} columns show headings or markers inside the width`, () => {
      const entries = describeImages(paths);
      const shown = buildView(entries, mergeView({ preferences: {}, agent: { query: "group:prefix" }, user: {} }))!;
      const view = new Carousel(shown.paths, theme, () => 45, () => {}, () => {}, { layout, sections: shown.sections, grid: { columns: 2, rows: 3 } });
      const lines = view.render(width);
      lines.forEach((line, row) => {
        assert.ok(visibleWidth(withoutImages(line)) <= width, `line ${row} is wider than ${width}`);
        assert.ok(imageHeaders(line) <= 1, `line ${row} has two images`);
      });
      const text = lines.map(withoutImages).join("\n");
      if (layout === "grid") assert.match(text, /shot-de · 2[\s\S]*shot-fr · 1[\s\S]*shot-it · 1/);
      else assert.match(text, /▌shot-de[\s\S]*▌shot-fr/);
      assert.match(lines[0]!, /shot-de/);
    });
  }
}

function carousel(layout: Layout = "spotlight", done: (result: CarouselResult) => void = () => {}, shownFolder: string | null = folder): Carousel {
  const rules = { entries: describeImages(paths), preferences: {}, agent: {}, preferencesFile: preferencesPath(), folder: shownFolder ?? undefined };
  return new Carousel(paths, theme, () => 45, () => {}, done, { layout, rules });
}

function type(view: Carousel, keys: string): void {
  for (const key of keys) view.handleInput(key);
}

function header(view: Carousel): string {
  return withoutImages(view.render(100)[0]!);
}
