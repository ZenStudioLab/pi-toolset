import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities, visibleWidth } from "@earendil-works/pi-tui";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { LAYOUTS, type Layout } from "../../extensions/image-carousel/layout.ts";
import { imageHeaders, plainTheme as theme, png, withoutImages } from "./helpers.ts";

const SCREEN_ROWS = 45;
const IMAGE_COUNT = 5;

let folder = "";
let paths: string[] = [];

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-render-"));
  paths = Array.from({ length: IMAGE_COUNT }, (_, i) => {
    const path = join(folder, `image-${i + 1}.png`);
    writeFileSync(path, png(24 + i * 8, 16));
    return path;
  });
});

after(() => {
  resetCapabilitiesCache();
  rmSync(folder, { recursive: true, force: true });
});

for (const layout of LAYOUTS) {
  for (const width of [80, 160]) {
    test(`${layout} layout at ${width} columns fits the width and draws one image per line`, () => {
      const lines = carousel(layout).render(width);
      assert.ok(lines.length > 0);
      let headers = 0;
      lines.forEach((line, row) => {
        assert.ok(visibleWidth(withoutImages(line)) <= width, `${layout} ${width}: line ${row} is wider than the width`);
        const onLine = imageHeaders(line);
        assert.ok(onLine <= 1, `${layout} ${width}: line ${row} has ${onLine} images`);
        headers += onLine;
      });
      assert.ok(headers >= 1, `${layout} ${width}: no image was drawn`);
    });
  }
}

test("Right moves to the next image and Escape closes with the index and layout", () => {
  let result: CarouselResult | undefined;
  const view = carousel("filmstrip", (r) => (result = r));
  view.render(120);
  view.handleInput("\x1b[C");
  view.handleInput("\x1b");
  assert.deepEqual(result, { index: 1, layout: "filmstrip" });
});

test("v and a layout letter change the layout that Escape reports", () => {
  let result: CarouselResult | undefined;
  const view = carousel("spotlight", (r) => (result = r));
  view.handleInput("v");
  view.handleInput("g");
  view.handleInput("\x1b");
  assert.deepEqual(result, { index: 0, layout: "grid", view: { layout: "grid" } });
});

function carousel(layout: Layout, done: (result: CarouselResult) => void = () => {}): Carousel {
  return new Carousel(paths, theme, () => SCREEN_ROWS, () => {}, done, { layout });
}
