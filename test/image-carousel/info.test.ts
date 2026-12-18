import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { factsText, formatBytes, formatModified, infoText, readFacts } from "../../extensions/image-carousel/info.ts";

test("file sizes are written in B, KB and MB with one decimal under 10", () => {
  assert.equal(formatBytes(309), "309 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(84 * 1024), "84 KB");
  assert.equal(formatBytes(3.5 * 1024 * 1024), "3.5 MB");
  assert.equal(formatBytes(20 * 1024 * 1024), "20 MB");
});

test("the date modified is local time as YYYY-MM-DD HH:mm", () => {
  assert.equal(formatModified(new Date(2026, 11, 18, 9, 5).getTime()), "2026-12-18 09:05");
});

test("the info line gives pixel size, file size and date modified, leaving out what is unknown", () => {
  const modifiedMs = new Date(2026, 11, 18, 10, 41).getTime();
  assert.equal(factsText({ pixels: { widthPx: 1280, heightPx: 720 }, bytes: 86016, modifiedMs }), "1280×720 px · 84 KB · modified 2026-12-18 10:41");
  assert.equal(factsText({ bytes: 5 }), "5 B");
  assert.equal(factsText({}), "no information");
});

test("with two images each part of the info line is led by its file name", () => {
  const facts = { pixels: { widthPx: 10, heightPx: 20 }, bytes: 7 };
  assert.equal(infoText([{ path: "/x/a.png", facts }]), "10×20 px · 7 B");
  assert.equal(infoText([{ path: "/x/a.png", facts }, { path: "/x/b.png", facts: { bytes: 9 } }]), "a.png: 10×20 px · 7 B  │  b.png: 9 B");
});

test("facts are read from the file, and a vanished file keeps only the pixel size", () => {
  const folder = mkdtempSync(join(tmpdir(), "carousel-info-"));
  try {
    const path = join(folder, "a.png");
    writeFileSync(path, "12345");
    const facts = readFacts(path, { widthPx: 1, heightPx: 2 });
    assert.equal(facts.bytes, 5);
    assert.ok(facts.modifiedMs! > 0);
    assert.deepEqual(readFacts(join(folder, "gone.png"), { widthPx: 1, heightPx: 2 }), { pixels: { widthPx: 1, heightPx: 2 } });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
