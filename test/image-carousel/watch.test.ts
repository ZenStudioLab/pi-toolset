import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities } from "@earendil-works/pi-tui";
import { Carousel, type CarouselResult } from "../../extensions/image-carousel/carousel.ts";
import { collectImages, describeImages } from "../../extensions/image-carousel/images.ts";
import type { ImageEntry } from "../../extensions/image-carousel/query.ts";
import { watchFolder, watchImages } from "../../extensions/image-carousel/watch.ts";
import { plainTheme as theme, png, withoutImages } from "./helpers.ts";

const NO_CAPTIONS = new Map<string, string>();
let root = "";
let counter = 0;

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  root = mkdtempSync(join(tmpdir(), "carousel-watch-"));
});

after(() => {
  resetCapabilitiesCache();
  rmSync(root, { recursive: true, force: true });
});

function newFolder(names: string[]): string {
  const folder = join(root, `case-${counter++}`);
  mkdirSync(folder);
  for (const name of names) writeFileSync(join(folder, name), png(16, 8));
  return folder;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const names = (entries: ImageEntry[]) => entries.map((e) => e.path.split("/").pop());

/** Resolves with the next list the watcher reports, and how long it took. */
function nextList(start: (onList: (entries: ImageEntry[]) => void) => () => void): { stop: () => void; next: () => Promise<{ entries: ImageEntry[]; ms: number }> } {
  let waiting: ((entries: ImageEntry[]) => void) | undefined;
  const stop = start((entries) => waiting?.(entries));
  return {
    stop,
    next: () => {
      const began = Date.now();
      return new Promise((resolve) => (waiting = (entries) => resolve({ entries, ms: Date.now() - began })));
    },
  };
}

function activeResources(): string[] {
  return process.getActiveResourcesInfo().filter((name) => name === "Timeout" || name === "FSEvent");
}

test("added and removed images change the list within 2 seconds", async () => {
  const folder = newFolder(["a.png", "b.png"]);
  const watching = nextList((onList) => watchImages(folder, () => collectImages({ folder, cwd: root }), NO_CAPTIONS, onList));
  try {
    const added = watching.next();
    writeFileSync(join(folder, "c.png"), png(16, 8));
    const afterAdd = await added;
    assert.deepEqual(names(afterAdd.entries), ["a.png", "b.png", "c.png"]);
    assert.ok(afterAdd.ms < 2000, `the added file took ${afterAdd.ms} ms`);

    const removed = watching.next();
    unlinkSync(join(folder, "a.png"));
    const afterRemove = await removed;
    assert.deepEqual(names(afterRemove.entries), ["b.png", "c.png"]);
    assert.ok(afterRemove.ms < 2000, `the removed file took ${afterRemove.ms} ms`);
  } finally {
    watching.stop();
  }
});

test("a burst of new files is reported once, and files that are not images are not reported", async () => {
  const folder = newFolder(["a.png"]);
  const lists: string[][] = [];
  const stop = watchImages(folder, () => collectImages({ folder, cwd: root }), NO_CAPTIONS, (entries) => lists.push(names(entries) as string[]));
  try {
    writeFileSync(join(folder, "notes.txt"), "not an image");
    for (const name of ["b.png", "c.png", "d.png", "e.png"]) writeFileSync(join(folder, name), png(16, 8));
    await sleep(900);
    assert.deepEqual(lists, [["a.png", "b.png", "c.png", "d.png", "e.png"]]);
  } finally {
    stop();
  }
});

test("without a working watcher the folder is re-read on the poll interval", async () => {
  const folder = join(root, `case-${counter++}`);
  let seen: string[] | undefined;
  const stop = watchImages(folder, () => collectImages({ folder, cwd: root }), NO_CAPTIONS, (entries) => (seen = names(entries) as string[]), { pollMs: 100 });
  try {
    mkdirSync(folder);
    writeFileSync(join(folder, "late.png"), png(16, 8));
    await sleep(500);
    assert.deepEqual(seen, ["late.png"]);
  } finally {
    stop();
  }
});

test("a watcher with the default settings polls every 2 seconds and debounces 300 ms", async () => {
  const folder = newFolder([]);
  let signature = "one";
  let calls = 0;
  const stop = watchFolder(folder, () => signature, () => calls++);
  try {
    signature = "two";
    await sleep(150);
    assert.equal(calls, 0, "an unreported change waits for the poll");
    await sleep(2100);
    assert.equal(calls, 1);
  } finally {
    stop();
  }
});

test("stopping ends the watcher and its timers, and an abort signal stops it too", async () => {
  const folder = newFolder(["a.png"]);
  const baseline = activeResources();
  let calls = 0;
  const stop = watchFolder(folder, () => String(Math.random()), () => calls++, { pollMs: 20, debounceMs: 5 });
  await sleep(100);
  assert.ok(calls > 0);
  assert.ok(activeResources().length > baseline.length, "a running watcher holds a timer");
  stop();
  const stoppedCalls = calls;
  writeFileSync(join(folder, "b.png"), png(16, 8));
  await sleep(150);
  assert.equal(calls, stoppedCalls, "nothing is reported after stop");
  assert.deepEqual(activeResources(), baseline, "no timer or file watcher is left");

  const controller = new AbortController();
  watchFolder(folder, () => String(Math.random()), () => calls++, { pollMs: 20, debounceMs: 5, signal: controller.signal });
  controller.abort();
  const abortedCalls = calls;
  await sleep(100);
  assert.equal(calls, abortedCalls);
  assert.deepEqual(activeResources(), baseline);

  const aborted = new AbortController();
  aborted.abort();
  watchFolder(folder, () => "x", () => calls++, { signal: aborted.signal });
  assert.deepEqual(activeResources(), baseline, "an already aborted signal starts nothing");
});

test("the carousel keeps the selected image when the list changes and applies the view rules to new files", () => {
  const folder = newFolder(["a.png", "b.png", "c.png"]);
  const at = (name: string) => join(folder, name);
  const listed = (...files: string[]) => describeImages(files.map(at));
  let renders = 0;
  let result: CarouselResult | undefined;
  const rules = { entries: listed("a.png", "b.png", "c.png"), preferences: {}, agent: { query: "-skip" }, preferencesFile: join(folder, "none.json") };
  const view = new Carousel(["a.png", "b.png", "c.png"].map(at), theme, () => 45, () => renders++, (r) => (result = r), { rules });
  const header = () => withoutImages(view.render(100)[0]!);
  view.handleInput("l");
  assert.match(header(), /b\.png.*2 \/ 3/);

  view.relist(listed("a.png", "b.png", "c.png", "d.png", "skip-e.png"));
  assert.match(header(), /b\.png.*2 \/ 4/, "d.png joined, skip-e.png was hidden by the agent's query");

  const rendersBefore = renders;
  view.relist(listed("a.png", "b.png", "c.png", "d.png", "skip-e.png", "skip-f.png"));
  assert.equal(renders, rendersBefore, "a change that shows nothing new redraws nothing");

  view.relist(listed("b.png", "c.png", "d.png"));
  assert.match(header(), /b\.png.*1 \/ 3/, "a.png left, b.png stays selected");

  view.handleInput("p");
  view.relist(listed("b.png", "c.png", "d.png", "g.png"));
  view.handleInput("l");
  view.handleInput("l");
  view.handleInput("l");
  view.handleInput("p");
  assert.match(header(), /g\.png.*4 \/ 4/);
  view.relist(listed("c.png", "d.png", "g.png"));
  assert.match(header(), /g\.png.*3 \/ 3/);
  view.relist(listed("c.png", "d.png"));
  assert.match(header(), /d\.png.*2 \/ 2/, "the selected image left: the nearest position is selected");

  view.handleInput("\x1b");
  assert.deepEqual(result?.marks?.picked, [at("b.png"), at("g.png")], "marks on files that joined are reported");
  assert.deepEqual(result?.paths, [at("c.png"), at("d.png")]);
  assert.equal(result?.index, 1);
});
