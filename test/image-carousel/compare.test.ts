import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { getCellDimensions, resetCapabilitiesCache, setCapabilities, visibleWidth } from "@earendil-works/pi-tui";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { fitCells } from "../../extensions/image-carousel/rects.ts";
import { imageHeaders, plainTheme as theme, png, withoutImages } from "./helpers.ts";

const SCREEN_ROWS = 45;
const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const ESC = "\x1b";

let folder = "";
let before1 = "";
let after1 = "";
let tall = "";
let wide = "";

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-compare-"));
  before1 = join(folder, "before.png");
  after1 = join(folder, "after.png");
  tall = join(folder, "tall.png");
  wide = join(folder, "wide.png");
  writeFileSync(before1, png(160, 100));
  writeFileSync(after1, png(100, 160));
  writeFileSync(tall, png(50, 50));
  writeFileSync(wide, png(160, 100));
});

after(() => {
  resetCapabilitiesCache();
  rmSync(folder, { recursive: true, force: true });
});

interface Open {
  view: Carousel;
  written: string[];
  closed: () => CarouselResult | undefined;
}

function open(layout: string, paths: string[], pairs?: [string, string][]): Open {
  let result: CarouselResult | undefined;
  const written: string[] = [];
  const view = new Carousel(paths, theme, () => SCREEN_ROWS, () => {}, (r) => (result = r), { layout: layout as never, pairs, write: (data) => written.push(data) });
  return { view, written, closed: () => result };
}

const press = (view: Carousel, ...keys: string[]) => keys.forEach((key) => view.handleInput(key));

/** The controls of every Kitty image header on the screen, in order. */
function headers(lines: string[]): Record<string, string>[] {
  return lines.flatMap((line) => [...line.matchAll(/\x1b_G([^;\x1b]*);/g)].map((m) => m[1]!).filter((c) => !c.startsWith("m=")).map((c) => Object.fromEntries(c.split(",").map((p) => p.split("=") as [string, string]))));
}

function assertFits(lines: string[], width: number): void {
  lines.forEach((line, row) => {
    assert.ok(visibleWidth(withoutImages(line)) <= width, `line ${row} is wider than ${width}`);
    assert.ok(imageHeaders(line) <= 1, `line ${row} has ${imageHeaders(line)} image headers`);
  });
}

for (const width of [80, 160]) {
  test(`compare with a pair at ${width} columns puts before on the left and after on the right, names above, one image header per line`, () => {
    const { view } = open("compare", [before1, after1], [[before1, after1]]);
    const lines = view.render(width);
    assertFits(lines, width);
    const names = withoutImages(lines[1]!);
    assert.ok(names.indexOf("before.png") >= 0 && names.indexOf("before.png") < width / 2);
    assert.ok(names.indexOf("after.png") > width / 2 - 1);
    const shown = headers(lines);
    assert.equal(shown.length, 2);
    const pane = Math.floor((width - 1) / 2);
    const rows = Math.max(...shown.map((h) => Number(h.r)));
    const cell = getCellDimensions();
    const expected = [fitCells({ widthPx: 160, heightPx: 100 }, pane, rows, cell).columns, fitCells({ widthPx: 100, heightPx: 160 }, width - 1 - pane, rows, cell).columns];
    assert.deepEqual(shown.map((h) => Number(h.c)).sort((a, b) => a - b), expected.sort((a, b) => a - b));
  });
}

test("compare without pairs shows the selected image and the next, and Right moves both along, wrapping", () => {
  const { view, closed } = open("compare", [before1, after1, tall]);
  assert.match(withoutImages(view.render(100)[1]!), /before\.png.*after\.png/);
  press(view, RIGHT, RIGHT);
  const wrapped = view.render(100);
  assert.match(withoutImages(wrapped[1]!), /tall\.png.*before\.png/);
  press(view, ESC);
  assert.deepEqual(closed(), { index: 2, layout: "compare" });
});

test("compare with a single image says so in the second pane", () => {
  const { view } = open("compare", [before1]);
  const lines = view.render(100).map(withoutImages);
  assert.ok(lines.some((l) => l.includes("(only one image)")));
});

test("Left and Right step through the agent's pairs, the header counts them, and the pair's first image is the selection", () => {
  const { view, closed } = open("compare", [before1, after1, tall], [
    [before1, after1],
    [tall, before1],
  ]);
  assert.match(view.render(100)[0]!, /pair 1 \/ 2/);
  press(view, RIGHT);
  const second = view.render(100);
  assert.match(second[0]!, /tall\.png.*pair 2 \/ 2/);
  assert.match(withoutImages(second[1]!), /tall\.png.*before\.png/);
  press(view, RIGHT);
  assert.match(view.render(100)[0]!, /pair 1 \/ 2/);
  press(view, LEFT, ESC);
  assert.deepEqual(closed(), { index: 2, layout: "compare" });
});

test("w starts a swipe at the middle: the first image up to the divider, the second from it, 10 % per step", () => {
  const { view } = open("compare", [before1, wide], [[before1, wide]]);
  press(view, "w");
  let lines = view.render(100);
  assertFits(lines, 100);
  assert.match(lines[0]!, /swipe 50%/);
  let [first, second] = headers(lines);
  assert.equal(first!.c, "50");
  assert.equal(first!.x, "0");
  assert.equal(first!.w, "80");
  assert.equal(first!.h, "100");
  assert.equal(second!.x, "80", "the second image continues where the first was cut");
  assert.equal(second!.c, "50");
  assert.equal(second!.w, "80");
  press(view, RIGHT, RIGHT);
  lines = view.render(100);
  assert.match(lines[0]!, /swipe 70%/);
  assert.ok(lines.some((l) => withoutImages(l).includes("70%")), "the label line names the divider");
  [first, second] = headers(lines);
  assert.equal(first!.c, "70");
  assert.equal(first!.w, "112");
  assert.equal(second!.c, "30");
  assert.equal(second!.x, "112");
  press(view, LEFT, LEFT, LEFT, LEFT);
  assert.match(view.render(100)[0]!, /swipe 30%/);
});

test("Escape leaves the swipe first, w returns to side by side, and a second Escape closes", () => {
  const { view, closed, written } = open("compare", [before1, after1], [[before1, after1]]);
  press(view, "w");
  view.render(100);
  press(view, ESC);
  assert.equal(closed(), undefined);
  assert.doesNotMatch(view.render(100)[0]!, /swipe/);
  assert.ok(written.join("").includes("a=d,d=I"), "the swiped pictures were deleted");
  assert.equal(headers(view.render(100)).filter((h) => h.x !== undefined).length, 0, "no source rectangle left on screen");
  press(view, ESC);
  assert.ok(closed());
});

test("swipe uses the same Kitty ids every render, each on exactly one line, and closing deletes every id", () => {
  const { view, written, closed } = open("compare", [before1, after1], [[before1, after1]]);
  press(view, "w");
  const ids = headers(view.render(100)).map((h) => h.i);
  assert.equal(new Set(ids).size, 2);
  press(view, RIGHT);
  assert.deepEqual(headers(view.render(100)).map((h) => h.i), ids);
  press(view, ESC, ESC);
  assert.ok(closed());
  for (const id of ids) assert.ok(written.join("").includes(`\x1b_Ga=d,d=I,i=${id},q=2\x1b\\`), `id ${id} deleted on close`);
});

test("z zooms to 2x and 4x with source rectangles, l and j pan without passing the edges, and z again returns to the whole picture", () => {
  const { view } = open("spotlight", [before1, after1]);
  press(view, "z");
  let lines = view.render(100);
  assertFits(lines, 100);
  assert.match(lines[0]!, /zoom 2x/);
  assert.deepEqual(pickRect(headers(lines)[0]!), { x: 40, y: 25, w: 80, h: 50 });
  press(view, "l");
  assert.deepEqual(pickRect(headers(view.render(100))[0]!), { x: 60, y: 25, w: 80, h: 50 });
  press(view, "l", "l", "l", "j", "j", "j");
  assert.deepEqual(pickRect(headers(view.render(100))[0]!), { x: 80, y: 50, w: 80, h: 50 });
  press(view, "z");
  lines = view.render(100);
  assert.match(lines[0]!, /zoom 4x/);
  assert.deepEqual(pickRect(headers(lines)[0]!), { x: 100, y: 63, w: 40, h: 25 });
  press(view, "z");
  lines = view.render(100);
  assert.doesNotMatch(lines[0]!, /zoom/);
  assert.equal(headers(lines).filter((h) => h.x !== undefined).length, 0);
});

test("a zoomed placement keeps its id between renders, transmits on its own line, and its cell size follows the visible part", () => {
  const { view } = open("spotlight", [before1, after1]);
  press(view, "z");
  const first = view.render(100);
  const again = view.render(100);
  assert.equal(headers(first)[0]!.i, headers(again)[0]!.i);
  assert.equal(first.join("").match(/a=T/g)?.length, 1);
  const controls = headers(first)[0]!;
  assert.equal(controls.c, String(fitCells({ widthPx: 80, heightPx: 50 }, 100, SCREEN_ROWS, getCellDimensions()).columns));
});

test("leaving zoom with Escape deletes the zoomed picture and does not close; moving to another image resets the zoom", () => {
  const { view, written, closed } = open("spotlight", [before1, after1]);
  press(view, "z");
  const id = headers(view.render(100))[0]!.i;
  press(view, ESC);
  assert.equal(closed(), undefined);
  assert.ok(written.join("").includes(`\x1b_Ga=d,d=I,i=${id},q=2\x1b\\`));
  assert.equal(headers(view.render(100)).filter((h) => h.x !== undefined).length, 0);
  press(view, "z", "q");
  assert.equal(closed(), undefined, "q leaves zoom like Escape");
  press(view, "z");
  view.render(100);
  written.length = 0;
  press(view, "\x1b[F");
  assert.ok(written.join("").includes("a=d,d=I"), "the zoomed picture of the first image is deleted");
  assert.doesNotMatch(view.render(100)[0]!, /zoom/);
});

test("while zoomed the arrows pan instead of moving, and switching layout ends the zoom", () => {
  const { view, written } = open("sidebar", [before1, after1, tall]);
  press(view, "z");
  view.render(120);
  press(view, RIGHT, "j");
  assert.match(view.render(120)[0]!, /before\.png.*1 \/ 3.*zoom 2x/);
  written.length = 0;
  press(view, "\t");
  assert.doesNotMatch(view.render(120)[0]!, /zoom/);
  assert.ok(written.join("").includes("a=d,d=I"));
});

test("zoom works in the filmstrip, and the thumbnails keep one image header per line", () => {
  const { view } = open("filmstrip", [before1, after1, tall]);
  press(view, "z");
  const lines = view.render(120);
  assertFits(lines, 120);
  assert.equal(headers(lines).filter((h) => h.x !== undefined).length, 1);
  assert.ok(headers(lines).length > 1, "thumbnails are still drawn");
});

test("i toggles an info line with pixel size, file size and date modified", () => {
  const { view } = open("spotlight", [before1, after1]);
  assert.ok(!view.render(100).some((l) => l.includes("160×100 px")));
  press(view, "i");
  const info = view.render(100).find((l) => l.includes("160×100 px"));
  assert.ok(info, "the info line is shown");
  assert.match(info!, /160×100 px · \d+(\.\d)? (B|KB) · modified \d{4}-\d\d-\d\d \d\d:\d\d/);
  press(view, "i");
  assert.ok(!view.render(100).some((l) => l.includes("160×100 px")));
});

test("in compare the info line describes both images", () => {
  const { view } = open("compare", [before1, after1], [[before1, after1]]);
  press(view, "i");
  const info = withoutImages(view.render(120).find((l) => l.includes("160×100 px"))!);
  assert.ok(info.includes("before.png: 160×100 px") && info.includes("after.png: 100×160 px"), info);
});

test("y copies the selected path through the writer and the help line area confirms it; the next key clears the notice", () => {
  const { view, written } = open("spotlight", [before1, after1]);
  press(view, "y");
  assert.deepEqual(written, [`\x1b]52;c;${Buffer.from(before1).toString("base64")}\x07`]);
  assert.ok(view.render(100).at(-1)!.includes(`Copied path: ${before1}`));
  press(view, RIGHT);
  assert.ok(!view.render(100).at(-1)!.includes("Copied path"));
});

test("on a terminal without Kitty graphics z and w only show a notice, and compare shows file names", () => {
  setCapabilities({ images: null, trueColor: true, hyperlinks: false });
  try {
    const { view } = open("compare", [before1, after1], [[before1, after1]]);
    const lines = view.render(100);
    assert.equal(headers(lines).length, 0);
    press(view, "w");
    assert.match(view.render(100).at(-1)!, /Swipe needs a terminal with the Kitty graphics protocol/);
    press(view, "\t");
    press(view, "z");
    assert.match(view.render(100).at(-1)!, /Zoom needs a terminal with the Kitty graphics protocol/);
  } finally {
    setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  }
});

test("the help line lists the keys of the current state", () => {
  const { view } = open("compare", [before1, after1], [[before1, after1]]);
  assert.match(view.render(200).at(-1)!, /w swipe.*i info.*o open.*y copy/);
  press(view, "w");
  assert.match(view.render(200).at(-1)!, /move the divider.*w side by side/);
  press(view, "w", "\t");
  press(view, "z");
  assert.match(view.render(200).at(-1)!, /pan.*z next zoom.*leave zoom/);
});

function pickRect(h: Record<string, string>): { x: number; y: number; w: number; h: number } {
  return { x: Number(h.x), y: Number(h.y), w: Number(h.w), h: Number(h.h) };
}
