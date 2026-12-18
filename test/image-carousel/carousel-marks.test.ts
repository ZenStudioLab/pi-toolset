import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities, visibleWidth } from "@earendil-works/pi-tui";
import { Carousel, type CarouselOptions, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { describeImages } from "../../extensions/image-carousel/images.ts";
import { LAYOUTS, type Layout } from "../../extensions/image-carousel/layout.ts";
import { imageHeaders, plainTheme as theme, png, withoutImages } from "./helpers.ts";

const COUNT = 6;
const CAPTION = "before, 390 px phone";

let folder = "";
let paths: string[] = [];

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-marks-"));
  paths = Array.from({ length: COUNT }, (_, i) => {
    const path = join(folder, `image-${i + 1}.png`);
    writeFileSync(path, png(32, 16));
    return path;
  });
});

after(() => {
  resetCapabilitiesCache();
  rmSync(folder, { recursive: true, force: true });
});

test("p on image 2, x on image 5 and then p on image 5 leaves images 2 and 5 picked and none rejected", () => {
  const { view, closed } = open();
  type(view, "lp" + "lllx" + "p");
  type(view, "\x1b");
  assert.deepEqual(closed()?.marks, { picked: [paths[1], paths[4]], rejected: [], selected: [], stars: {} });
});

test("two picks and one 4-star rating close with exactly those marks and no unmarked image", () => {
  const { view, closed } = open();
  type(view, "p" + "ll" + "p" + "4" + "\x1b");
  const result = closed()!;
  assert.deepEqual(result.marks, { picked: [paths[0], paths[2]], rejected: [], selected: [], stars: { [paths[2]!]: 4 } });
  assert.equal(result.view, undefined);
});

test("0 clears the stars, Space toggles selection, and a carousel with no marks reports none", () => {
  const { view, closed } = open();
  type(view, "30\x1b");
  assert.equal(closed()?.marks, undefined);
  const second = open();
  type(second.view, "  \x1b");
  assert.equal(second.closed()?.marks, undefined);
  const third = open();
  type(third.view, " \x1b");
  assert.deepEqual(third.closed()?.marks?.selected, [paths[0]]);
});

test("digits no longer switch layouts, Tab and Shift+Tab cycle them, and v then a letter picks one", () => {
  const { view, closed } = open();
  type(view, "4");
  assert.match(view.render(100)[0]!, /spotlight/);
  type(view, "\t");
  assert.match(view.render(100)[0]!, /filmstrip/);
  type(view, "\x1b[Z\x1b[Z\x1b[Z");
  assert.match(view.render(100)[0]!, /grid/);
  type(view, "vb");
  assert.match(view.render(100)[0]!, /sidebar/);
  type(view, "\x1b");
  assert.equal(closed()?.layout, "sidebar");
});

test("Esc leaves the layout picker first, then closes", () => {
  const { view, closed } = open();
  type(view, "v");
  assert.ok(view.render(100).some((line) => line.includes("layout: s spotlight")));
  type(view, "\x1b");
  assert.equal(closed(), undefined);
  assert.ok(!view.render(100).some((line) => line.includes("layout: s spotlight")));
  type(view, "\x1b");
  assert.ok(closed());
});

test("Enter closes nothing in spotlight, filmstrip and sidebar, and opens the tile in spotlight from the grid", () => {
  for (const layout of ["spotlight", "filmstrip", "sidebar"] as Layout[]) {
    const { view, closed } = open({ layout });
    type(view, "\r");
    assert.equal(closed(), undefined, `Enter closed the ${layout} layout`);
  }
  const { view, closed } = open({ layout: "grid" });
  type(view, "l\r");
  assert.equal(closed(), undefined);
  assert.match(view.render(100)[0]!, /image-2\.png.*2 \/ 6.*spotlight/);
});

test("marks show on the header and on grid tiles and filmstrip thumbnails", () => {
  const { view } = open({ layout: "grid" });
  type(view, "p" + "l" + "x" + "l" + "4");
  const grid = view.render(120).map(withoutImages).join("\n");
  assert.match(grid, /┌[─ ]*✓ [─]*┐/);
  assert.match(grid, /✗/);
  assert.match(grid, /★4/);
  assert.match(view.render(120)[0]!, /image-3\.png.*★4.*marked ✓1 ✗1 ★1/);
  type(view, "\x1b[Z\x1b[Z");
  const strip = view.render(120).map(withoutImages).join("\n");
  assert.match(strip, /✓/);
  assert.match(strip, /★4/);
});

test("a caption shows under the large image and on the tile's bottom edge, cut to fit", () => {
  const captions = new Map([[paths[0]!, CAPTION]]);
  const raw = open({ captions }).view.render(100);
  const captionRow = raw.findIndex((line) => withoutImages(line).trim() === CAPTION);
  assert.ok(captionRow > raw.findLastIndex((line) => imageHeaders(line) > 0), "the caption line is under the picture");
  const grid = open({ layout: "grid", captions }).view.render(100).map(withoutImages).join("\n");
  assert.match(grid, /└─ 1 before, 390 px phone/);
  const narrow = open({ layout: "grid", captions, grid: { columns: 6, rows: 1 } }).view.render(100).map(withoutImages).join("\n");
  assert.match(narrow, /└─ 1 before,[^\n]*…/);
});

test("with actions, Enter opens a menu inside the carousel, Esc closes only the menu, and a choice closes the carousel", () => {
  const actions = [{ name: "vary", label: "Make more like this" }, { name: "use", label: "Use this one" }];
  const { view, closed } = open({ actions });
  type(view, "ll\r");
  const menu = view.render(100);
  assert.ok(menu.some((line) => line.includes("▸ 1 Make more like this")));
  assert.ok(menu.some((line) => line.includes("2 Use this one")));
  assert.ok(menu.some((line) => line.includes("image-3.png")));
  type(view, "\x1b");
  assert.equal(closed(), undefined);
  assert.ok(!view.render(100).some((line) => line.includes("Make more like this")));
  type(view, "\r\r");
  assert.deepEqual(closed(), { index: 2, layout: "spotlight", action: actions[0] });
});

test("the action menu moves with the arrows and chooses by number", () => {
  const actions = [{ name: "vary", label: "Make more like this" }, { name: "use", label: "Use this one" }];
  const first = open({ actions });
  type(first.view, "\r\x1b[B\r");
  assert.equal(first.closed()?.action?.name, "use");
  const second = open({ actions });
  type(second.view, "\r1");
  assert.equal(second.closed()?.action?.name, "vary");
  const third = open({ actions });
  type(third.view, "\r9");
  assert.equal(third.closed(), undefined);
});

test("a menu with 6 actions takes at most 7 lines under the images", () => {
  const actions = Array.from({ length: 6 }, (_, i) => ({ name: `a${i}`, label: `Action ${i}` }));
  const { view } = open({ actions });
  const before = view.render(100).length;
  type(view, "\r");
  assert.ok(view.render(100).length - before <= 6, "the menu replaces the help line, so it adds at most 6 lines");
});

test("a mark filter keeps the marked-then-unmarked image shown until the user moves", () => {
  const { view, closed } = open({ withRules: true });
  type(view, "p" + "ll" + "p" + "\x1b[H");
  type(view, "/picked\r");
  assert.match(header(view), /image-1\.png.*1 \/ 2/);
  type(view, "p");
  assert.match(header(view), /image-1\.png.*1 \/ 2/, "image 1 stays after being unpicked");
  type(view, "l");
  assert.match(header(view), /image-3\.png.*1 \/ 1/, "moving drops the unpicked image from the list");
  type(view, "\x1b");
  assert.deepEqual(closed()?.marks, { picked: [paths[2]], rejected: [], selected: [], stars: {} });
  assert.deepEqual(closed()?.paths, [paths[2]]);
});

test("a mark filter that matches nothing says No images match and changes nothing", () => {
  const { view } = open({ withRules: true });
  type(view, "/stars>=3\r");
  assert.ok(view.render(100).some((line) => line.includes("No images match")));
  assert.match(header(view), /1 \/ 6/);
});

test("the / field and S prompt still take their keys, and q or digits typed in them are text", () => {
  const { view, closed } = open({ withRules: true });
  type(view, "/image-4q5\r");
  assert.equal(closed(), undefined);
  assert.match(header(view), /No images match|1 \/ 6/);
  type(view, "\x1b");
  type(view, "S");
  assert.ok(view.render(100).some((line) => line.includes("the default for every folder")));
  type(view, "1");
  assert.equal(closed(), undefined);
  type(view, "\x1b");
  assert.ok(!view.render(100).some((line) => line.includes("the default for every folder")));
});

for (const layout of LAYOUTS) {
  for (const width of [60, 80, 160]) {
    test(`${layout} at ${width} columns with marks, captions and a menu fits the width with one image per line`, () => {
      const captions = new Map(paths.map((path, i) => [path, `caption ${i + 1} is rather long to force cutting at narrow widths`]));
      const actions = [{ name: "vary", label: "Make more like this" }];
      const { view } = open({ layout, captions, actions });
      type(view, "p" + "l" + "x" + "l" + "5" + " ");
      for (const keys of ["", "\r"]) {
        type(view, keys);
        view.render(width).forEach((line, row) => {
          assert.ok(visibleWidth(withoutImages(line)) <= width, `${layout} ${width}: line ${row} is wider than the width`);
          assert.ok(imageHeaders(line) <= 1, `${layout} ${width}: line ${row} has two images`);
        });
      }
    });
  }
}

function open(options: Omit<CarouselOptions, "rules"> & { withRules?: boolean } = {}): { view: Carousel; closed: () => CarouselResult | undefined } {
  let result: CarouselResult | undefined;
  const { withRules, ...rest } = options;
  const view = new Carousel(paths, theme, () => 45, () => {}, (r) => (result = r), {
    ...rest,
    ...(withRules ? { rules: { entries: describeImages(paths), preferences: {}, agent: {}, preferencesFile: join(folder, "none", "config.json"), folder } } : {}),
  });
  return { view, closed: () => result };
}

function type(view: Carousel, keys: string): void {
  for (let i = 0; i < keys.length; i++) {
    if (keys[i] === "\x1b" && keys[i + 1] === "[") {
      const end = keys.slice(i + 2).search(/[A-Za-z~]/) + i + 2;
      view.handleInput(keys.slice(i, end + 1));
      i = end;
    } else view.handleInput(keys[i]!);
  }
}

function header(view: Carousel): string {
  return withoutImages(view.render(100)[0]!);
}
