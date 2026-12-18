import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateImageRows } from "@earendil-works/pi-tui";
import { CENTERED, centerInArea, clampPan, clampTenths, clipToColumns, dividerColumn, fitCells, nextZoom, panBy, zoomRect } from "../../extensions/image-carousel/rects.ts";

const IMAGE = { widthPx: 1000, heightPx: 800 };

test("zoom cycles 1x, 2x, 4x and back to 1x", () => {
  assert.equal(nextZoom(1), 2);
  assert.equal(nextZoom(2), 4);
  assert.equal(nextZoom(4), 1);
});

test("1x shows the whole picture, 2x half of each side around the centre, 4x a quarter", () => {
  assert.deepEqual(zoomRect(IMAGE, 1, CENTERED), { x: 0, y: 0, w: 1000, h: 800 });
  assert.deepEqual(zoomRect(IMAGE, 2, CENTERED), { x: 250, y: 200, w: 500, h: 400 });
  assert.deepEqual(zoomRect(IMAGE, 4, CENTERED), { x: 375, y: 300, w: 250, h: 200 });
});

test("a pan step is a quarter of the visible part: at 2x on 1000 px that is 125 px", () => {
  const right = panBy(CENTERED, 2, "right");
  assert.deepEqual(zoomRect(IMAGE, 2, right), { x: 375, y: 200, w: 500, h: 400 });
  const down = panBy(CENTERED, 2, "down");
  assert.deepEqual(zoomRect(IMAGE, 2, down), { x: 250, y: 300, w: 500, h: 400 });
  assert.deepEqual(zoomRect(IMAGE, 2, panBy(right, 2, "left")), zoomRect(IMAGE, 2, CENTERED));
});

test("panning stops at every edge of the picture", () => {
  for (const zoom of [2, 4]) {
    let pan = CENTERED;
    for (let i = 0; i < 20; i++) pan = panBy(pan, zoom, "right");
    let rect = zoomRect(IMAGE, zoom, pan);
    assert.equal(rect.x + rect.w, 1000, `right edge at ${zoom}x`);
    for (let i = 0; i < 20; i++) pan = panBy(pan, zoom, "down");
    rect = zoomRect(IMAGE, zoom, pan);
    assert.equal(rect.y + rect.h, 800, `bottom edge at ${zoom}x`);
    for (let i = 0; i < 40; i++) pan = panBy(pan, zoom, "left");
    for (let i = 0; i < 40; i++) pan = panBy(pan, zoom, "up");
    rect = zoomRect(IMAGE, zoom, pan);
    assert.deepEqual([rect.x, rect.y], [0, 0], `top left at ${zoom}x`);
  }
});

test("a pan point outside the picture is clamped, and at 1x only the centre is possible", () => {
  assert.deepEqual(clampPan({ x: 5, y: -3 }, 2), { x: 0.75, y: 0.25 });
  assert.deepEqual(clampPan({ x: 0.9, y: 0.1 }, 1), CENTERED);
  assert.deepEqual(zoomRect(IMAGE, 4, { x: 9, y: 9 }), { x: 750, y: 600, w: 250, h: 200 });
});

test("rectangles stay inside odd-sized pictures", () => {
  const odd = { widthPx: 1001, heightPx: 333 };
  for (const zoom of [1, 2, 4]) {
    for (const pan of [CENTERED, { x: 0, y: 0 }, { x: 1, y: 1 }]) {
      const r = zoomRect(odd, zoom, pan);
      assert.ok(r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= odd.widthPx && r.y + r.h <= odd.heightPx, JSON.stringify({ zoom, pan, r }));
    }
  }
});

test("fitCells sizes a picture like Pi's image component", () => {
  const cell = { widthPx: 9, heightPx: 18 };
  assert.deepEqual(fitCells({ widthPx: 160, heightPx: 100 }, 100, 40, cell), { columns: 100, rows: calculateImageRows({ widthPx: 160, heightPx: 100 }, 100, cell) });
  assert.deepEqual(fitCells({ widthPx: 100, heightPx: 160 }, 100, 10, cell), { columns: 13, rows: 10 });
  assert.deepEqual(fitCells({ widthPx: 1, heightPx: 1 }, 0, 0, cell), { columns: 1, rows: 1 });
});

test("a picture is centred in its area", () => {
  assert.deepEqual(centerInArea({ columns: 40, rows: 10 }, 100, 20), { col: 30, row: 5, columns: 40, rows: 10 });
  assert.deepEqual(centerInArea({ columns: 100, rows: 30 }, 100, 20), { col: 0, row: 0, columns: 100, rows: 30 });
});

test("the swipe divider is a tenth of the width per step and stays between 0 and 10", () => {
  assert.equal(dividerColumn(100, 5), 50);
  assert.equal(dividerColumn(100, 7), 70);
  assert.equal(dividerColumn(95, 5), 48);
  assert.equal(clampTenths(-1), 0);
  assert.equal(clampTenths(11), 10);
});

test("a swipe splits one picture into two source rectangles that meet at the divider", () => {
  const placed = { col: 0, row: 0, columns: 100, rows: 30 };
  const image = { widthPx: 1600, heightPx: 1000 };
  const left = clipToColumns(placed, image, 0, 70)!;
  const right = clipToColumns(placed, image, 70, 100)!;
  assert.deepEqual(left, { rect: { x: 0, y: 0, w: 1120, h: 1000 }, col: 0, columns: 70 });
  assert.deepEqual(right, { rect: { x: 1120, y: 0, w: 480, h: 1000 }, col: 70, columns: 30 });
  assert.equal(left.rect.w + right.rect.w, image.widthPx);
});

test("a swipe cuts a centred picture only where it lies, and draws nothing outside it", () => {
  const placed = { col: 20, row: 0, columns: 60, rows: 20 };
  const image = { widthPx: 600, heightPx: 400 };
  assert.deepEqual(clipToColumns(placed, image, 0, 50), { rect: { x: 0, y: 0, w: 300, h: 400 }, col: 20, columns: 30 });
  assert.deepEqual(clipToColumns(placed, image, 50, 100), { rect: { x: 300, y: 0, w: 300, h: 400 }, col: 50, columns: 30 });
  assert.equal(clipToColumns(placed, image, 0, 20), undefined);
  assert.equal(clipToColumns(placed, image, 80, 100), undefined);
  assert.equal(clipToColumns(placed, image, 40, 40), undefined);
});

test("swipe rectangles at every divider position cover the picture exactly once", () => {
  const placed = { col: 3, row: 0, columns: 77, rows: 20 };
  const image = { widthPx: 1234, heightPx: 400 };
  for (let tenths = 1; tenths <= 9; tenths++) {
    const divider = dividerColumn(83, tenths);
    const a = clipToColumns(placed, image, 0, divider);
    const b = clipToColumns(placed, image, divider, 83);
    const total = (a?.rect.w ?? 0) + (b?.rect.w ?? 0);
    assert.equal(total, image.widthPx, `tenths ${tenths}`);
    assert.equal((a?.columns ?? 0) + (b?.columns ?? 0), placed.columns, `columns at ${tenths}`);
    if (a && b) assert.equal(a.rect.x + a.rect.w, b.rect.x, `rectangles meet at ${tenths}`);
  }
});
