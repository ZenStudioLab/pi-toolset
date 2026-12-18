import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities } from "@earendil-works/pi-tui";
import { ImageIds } from "../../extensions/image-carousel/kitty.ts";
import { swipeBlock } from "../../extensions/image-carousel/lensblocks.ts";
import { PictureCache } from "../../extensions/image-carousel/picture.ts";
import { plainTheme as theme, png } from "./helpers.ts";

let folder = "";

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-lensblocks-"));
});

after(() => {
  resetCapabilitiesCache();
  rmSync(folder, { recursive: true, force: true });
});

/** The source-rectangle widths (`w=`) of the block's placements, in order. */
function sourceWidths(sequences: string[]): number[] {
  return sequences.map((s) => Number(/[,_G]w=(\d+)/.exec(s)?.[1]));
}

test("the swipe divider is measured across the pictures, not the whole area, when they are narrower than it", () => {
  const paths = ["a.png", "b.png"].map((name) => join(folder, name));
  paths.forEach((path) => writeFileSync(path, png(50, 50)));
  const tools = { pictures: new PictureCache(paths, theme), ids: new ImageIds(), theme };
  for (const [tenths, expected] of [[5, 25], [7, 35], [3, 15]] as const) {
    const block = swipeBlock(tools, [{ index: 0, path: paths[0]! }, { index: 1, path: paths[1]! }], 100, 20, tenths);
    const [first, second] = sourceWidths(block.placements.map((p) => p.sequence));
    assert.ok(Math.abs(first! - expected) <= 2, `${tenths * 10}% of a 50-pixel picture is about ${expected} pixels, got ${first}`);
    assert.equal(first! + second!, 50, "the two parts make up one whole picture width");
  }
});
