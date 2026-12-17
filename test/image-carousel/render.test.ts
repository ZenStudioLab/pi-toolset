import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { deflateSync } from "node:zlib";
import { resetCapabilitiesCache, setCapabilities, visibleWidth } from "@earendil-works/pi-tui";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { LAYOUTS, type Layout } from "../../extensions/image-carousel/layout.ts";

const SCREEN_ROWS = 45;
const IMAGE_COUNT = 5;
const theme = { fg: (_color: string, text: string) => text } as never;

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

test("a layout key changes the layout that Escape reports", () => {
  let result: CarouselResult | undefined;
  const view = carousel("spotlight", (r) => (result = r));
  view.handleInput("4");
  view.handleInput("\x1b");
  assert.deepEqual(result, { index: 0, layout: "grid" });
});

function carousel(layout: Layout, done: (result: CarouselResult) => void = () => {}): Carousel {
  return new Carousel(paths, theme, () => SCREEN_ROWS, () => {}, done, { layout });
}

/**
 * The line without Kitty APC sequences (`ESC _ G ... ESC \`) and the cursor-up/down moves that
 * wrap them; none takes a cell, but `visibleWidth` does not know the cursor moves.
 */
function withoutImages(line: string): string {
  return line.replace(/\x1b_G[^\x1b]*\x1b\\/g, "").replace(/\x1b\[\d*[AB]/g, "");
}

/** Kitty image headers on a line; continuation chunks (`ESC _ G m=`) are not images. */
function imageHeaders(line: string): number {
  return (line.match(/\x1b_G(?!m=)/g) ?? []).length;
}

/** A valid width × height RGB PNG filled with one color. */
function png(width: number, height: number): Buffer {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x80)]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
