import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteKittyImage } from "@earendil-works/pi-tui";
import { Lens } from "../../extensions/image-carousel/lens.ts";
import { shownPairs } from "../../extensions/image-carousel/compare.ts";

const PATHS = ["/a.png", "/b.png", "/c.png"];

test("zoom cycles 1x, 2x, 4x and only the return to 1x deletes the zoomed picture", () => {
  const lens = new Lens();
  const id = lens.ids.idFor("zoom", "/a.png");
  assert.equal(lens.zoomed(), false);
  assert.equal(lens.cycleZoom(), "");
  assert.equal(lens.zoom, 2);
  assert.equal(lens.cycleZoom(), "");
  assert.equal(lens.zoom, 4);
  assert.equal(lens.cycleZoom(), deleteKittyImage(id));
  assert.equal(lens.zoom, 1);
  assert.equal(lens.endZoom(), "", "nothing to delete when not zoomed");
});

test("panning moves the visible part and a return to 1x centres it again", () => {
  const lens = new Lens();
  lens.cycleZoom();
  lens.panBy("right");
  assert.ok(lens.pan.x > 0.5);
  lens.cycleZoom();
  lens.cycleZoom();
  assert.deepEqual(lens.pan, { x: 0.5, y: 0.5 });
});

test("swipe starts at the middle, moves in tenths between 0 and 10, and ending it deletes the left and right pictures", () => {
  const lens = new Lens();
  const left = lens.ids.idFor("left", "/a.png");
  const right = lens.ids.idFor("right", "/b.png");
  lens.ids.idFor("zoom", "/a.png");
  lens.moveDivider(1);
  assert.equal(lens.swipe, undefined, "the divider only moves during a swipe");
  lens.startSwipe();
  assert.equal(lens.swipe, 5);
  lens.moveDivider(2);
  assert.equal(lens.swipe, 7);
  for (let i = 0; i < 20; i++) lens.moveDivider(1);
  assert.equal(lens.swipe, 10);
  for (let i = 0; i < 20; i++) lens.moveDivider(-1);
  assert.equal(lens.swipe, 0);
  assert.equal(lens.endSwipe(), deleteKittyImage(left) + deleteKittyImage(right));
  assert.equal(lens.swiping(), false);
});

test("end leaves zoom and swipe together", () => {
  const lens = new Lens();
  const zoom = lens.ids.idFor("zoom", "/a.png");
  const left = lens.ids.idFor("left", "/a.png");
  lens.cycleZoom();
  lens.startSwipe();
  assert.equal(lens.end(), deleteKittyImage(zoom) + deleteKittyImage(left));
  assert.equal(lens.end(), "");
});

test("without pairs compare shows the selected image and the next, wrapping; a single image has no partner", () => {
  const lens = new Lens();
  assert.deepEqual(lens.compared(PATHS, 0), { left: 0, right: 1 });
  assert.deepEqual(lens.compared(PATHS, 2), { left: 2, right: 0 });
  assert.deepEqual(lens.compared(["/a.png"], 0), { left: 0, right: undefined });
  assert.equal(lens.pairTo(PATHS, 1), undefined, "no pairs to step through");
});

test("pairs are stepped through with wrapping and give the pair's first image", () => {
  const lens = new Lens([
    ["/a.png", "/b.png"],
    ["/c.png", "/a.png"],
  ]);
  assert.deepEqual(lens.compared(PATHS, 1), { left: 0, right: 1 });
  assert.equal(lens.pairTo(PATHS, 1), 2);
  assert.deepEqual(lens.compared(PATHS, 0), { left: 2, right: 0 });
  assert.equal(lens.pairTo(PATHS, 2), 0);
  assert.equal(lens.pairTo(PATHS, -1), 2);
  assert.equal(lens.pairAt, 1);
});

test("pairs whose images the view hides are skipped, and the pair position stays inside what is left", () => {
  const pairs = [
    ["/a.png", "/b.png"],
    ["/c.png", "/a.png"],
  ] as const;
  assert.deepEqual(shownPairs(["/a.png", "/b.png"], pairs), [[0, 1]]);
  const lens = new Lens(pairs);
  lens.pairTo(PATHS, 1);
  assert.deepEqual(lens.compared(["/a.png", "/b.png"], 0), { left: 0, right: 1 });
  assert.equal(lens.status(["/a.png", "/b.png"], "compare"), "pair 1 / 1");
});

test("the header note names the zoom, the swipe divider or the pair", () => {
  const lens = new Lens([["/a.png", "/b.png"]]);
  assert.equal(lens.status(PATHS, "compare"), "pair 1 / 1");
  assert.equal(lens.status(PATHS, "grid"), "");
  lens.startSwipe();
  assert.equal(lens.status(PATHS, "compare"), "swipe 50%");
  lens.endSwipe();
  lens.cycleZoom();
  assert.equal(lens.status(PATHS, "spotlight"), "zoom 2x");
});
