import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectImages, mimeOf } from "../../extensions/image-carousel/images.ts";

test("folder listing keeps supported images in natural name order", () => {
  const dir = mkdtempSync(join(tmpdir(), "carousel-"));
  try {
    for (const f of ["img10.png", "img2.PNG", "a.jpg", "notes.txt", "vector.svg"]) writeFileSync(join(dir, f), "x");
    assert.deepEqual(collectImages({ folder: dir, cwd: "/" }).map((p) => p.slice(dir.length + 1)), ["a.jpg", "img2.PNG", "img10.png"]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("explicit images keep their order, resolve against cwd and drop missing or unsupported files", () => {
  const dir = mkdtempSync(join(tmpdir(), "carousel-"));
  try {
    writeFileSync(join(dir, "b.png"), "x");
    writeFileSync(join(dir, "a.webp"), "x");
    writeFileSync(join(dir, "c.bmp"), "x");
    assert.deepEqual(collectImages({ images: ["b.png", "a.webp", "c.bmp", "gone.png"], cwd: dir }), [join(dir, "b.png"), join(dir, "a.webp")]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("mime types come from the extension", () => {
  assert.equal(mimeOf("x.JPEG"), "image/jpeg");
  assert.equal(mimeOf("x.svg"), undefined);
});
