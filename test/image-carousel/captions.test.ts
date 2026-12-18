import assert from "node:assert/strict";
import { test } from "node:test";
import { captionMap } from "../../extensions/image-carousel/captions.ts";

const listed = ["/shots/a.png", "/shots/b.png", "shots/c.png"];

test("an array matches the listed images by position, skipping blanks", () => {
  const map = captionMap(["before, 390 px phone", "", "  after \n  desktop "], listed, "/work");
  assert.deepEqual([...map], [["/shots/a.png", "before, 390 px phone"], ["/work/shots/c.png", "after desktop"]]);
});

test("an object is keyed by path, relative paths resolve against the working directory, and unknown paths are dropped", () => {
  const map = captionMap({ "/shots/b.png": "second", "shots/c.png": "third", "/elsewhere/x.png": "nope" }, listed, "/work");
  assert.deepEqual([...map], [["/shots/b.png", "second"], ["/work/shots/c.png", "third"]]);
});

test("no captions give an empty map, and extra array entries are ignored", () => {
  assert.equal(captionMap(undefined, listed, "/work").size, 0);
  assert.equal(captionMap(["a", "b", "c", "d"], listed, "/work").size, 3);
});
