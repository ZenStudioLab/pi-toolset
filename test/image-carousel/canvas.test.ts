import assert from "node:assert/strict";
import { test } from "node:test";
import { finalize, hjoin, textBlock, vjoin, type Block } from "../../extensions/image-carousel/canvas.ts";

const image = (id: number, rows: number): Block => ({ width: 4, lines: ["....", "....", "...."].slice(0, rows), placements: [{ row: 0, col: 1, rows, sequence: `<${id}>` }] });

test("blocks join with offsets and padding", () => {
  const joined = hjoin([textBlock(2, ["ab"]), image(1, 2)]);
  assert.deepEqual(joined.lines, ["ab....", "  ...."]);
  assert.deepEqual(joined.placements, [{ row: 0, col: 3, rows: 2, sequence: "<1>" }]);
  const stacked = vjoin([textBlock(3, ["x"]), image(2, 2)]);
  assert.deepEqual(stacked.lines, ["x   ", "....", "...."]);
  assert.equal(stacked.placements[0]!.row, 1);
});

test("each image gets its own line, drawn from below with cursor moves when its top row is taken", () => {
  const lines = finalize(hjoin([image(1, 3), image(2, 3), image(3, 3)]));
  assert.equal(lines[0], ".<1>...........");
  assert.equal(lines[1], ".....\x1b[1A<2>\x1b[1B.......");
  assert.equal(lines[2], ".........\x1b[2A<3>\x1b[2B...");
});

test("an image with no free line is left out", () => {
  const lines = finalize(hjoin([image(1, 1), image(2, 1)]));
  assert.deepEqual(lines, [".<1>......."]);
});
