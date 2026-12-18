import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resolvePairs, withPairImages } from "../../extensions/image-carousel/pairs.ts";
import { png } from "./helpers.ts";

let folder = "";

before(() => {
  folder = mkdtempSync(join(tmpdir(), "carousel-pairs-"));
  for (const name of ["before.png", "after.png", "other.png"]) writeFileSync(join(folder, name), png(8, 8));
  writeFileSync(join(folder, "notes.txt"), "text");
});

after(() => rmSync(folder, { recursive: true, force: true }));

test("pairs resolve against the working directory and keep only pairs of two usable images", () => {
  const pairs = resolvePairs(
    [
      ["before.png", "after.png"],
      ["before.png", "missing.png"],
      ["before.png", "notes.txt"],
      ["before.png"],
      ["before.png", "after.png", "other.png"],
    ],
    folder,
  );
  assert.deepEqual(pairs, [[join(folder, "before.png"), join(folder, "after.png")]]);
  assert.deepEqual(resolvePairs(undefined, folder), []);
});

test("the pairs' images are added after the listed ones, once each", () => {
  const before = join(folder, "before.png");
  const after = join(folder, "after.png");
  assert.deepEqual(withPairImages([], [[before, after]]), [before, after]);
  assert.deepEqual(withPairImages([after, join(folder, "other.png")], [[before, after]]), [after, join(folder, "other.png"), before]);
});
