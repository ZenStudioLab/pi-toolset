import assert from "node:assert/strict";
import { test } from "node:test";
import { fitGrid, gridShape, moveInGrid, nextLayout, pageStart, previousLayout, windowStart } from "../../extensions/image-carousel/layout.ts";

test("automatic grids are near-square and capped at 12 tiles", () => {
  const shape = (n: number) => { const g = gridShape(n); return `${g.columns}x${g.rows}`; };
  assert.deepEqual([1, 2, 3, 4, 6, 9, 12, 109].map(shape), ["1x1", "2x1", "2x2", "2x2", "3x2", "3x3", "4x3", "4x3"]);
});

test("a requested grid wins, and a missing side is derived", () => {
  assert.deepEqual(gridShape(20, { columns: 5, rows: 2 }), { columns: 5, rows: 2 });
  assert.deepEqual(gridShape(20, { columns: 3 }), { columns: 3, rows: 3 });
  assert.deepEqual(gridShape(4, { rows: 1 }), { columns: 1, rows: 1 });
  assert.deepEqual(gridShape(4, { rows: 2 }), { columns: 2, rows: 2 });
});

test("grids shrink to fit the screen", () => {
  assert.deepEqual(fitGrid({ columns: 6, rows: 6 }, 50, 22), { columns: 4, rows: 4 });
  assert.deepEqual(fitGrid({ columns: 3, rows: 2 }, 5, 3), { columns: 1, rows: 1 });
});

test("grid arrows wrap sideways and stop at the ends vertically", () => {
  assert.equal(moveInGrid(0, 10, 3, "left"), 9);
  assert.equal(moveInGrid(9, 10, 3, "right"), 0);
  assert.equal(moveInGrid(1, 10, 3, "up"), 1);
  assert.equal(moveInGrid(4, 10, 3, "up"), 1);
  assert.equal(moveInGrid(7, 10, 3, "down"), 7);
  assert.equal(moveInGrid(6, 10, 3, "down"), 9);
});

test("windows and pages follow the selection", () => {
  assert.equal(windowStart(0, 20, 5), 0);
  assert.equal(windowStart(10, 20, 5), 8);
  assert.equal(windowStart(19, 20, 5), 15);
  assert.equal(windowStart(2, 3, 5), 0);
  assert.equal(pageStart(13, 12), 12);
  assert.equal(nextLayout("grid"), "compare");
  assert.equal(nextLayout("compare"), "spotlight");
  assert.equal(previousLayout("spotlight"), "compare");
});
