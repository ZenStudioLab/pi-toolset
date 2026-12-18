import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteKittyImage } from "@earendil-works/pi-tui";
import { ImageIds, sourcePlacement } from "../../extensions/image-carousel/kitty.ts";

const rect = { x: 80, y: 25, w: 80, h: 50 };

/** The controls of the first Kitty header in `sequence`, as a map. */
function controlsOf(sequence: string): Record<string, string> {
  const header = /^\x1b_G([^;]*);/.exec(sequence)?.[1] ?? "";
  return Object.fromEntries(header.split(",").map((pair) => pair.split("=") as [string, string]));
}

test("a placement carries its source rectangle, cell size, id and the cursor-stays flag in the first header", () => {
  const sequence = sourcePlacement("AAAA", { imageId: 77, rect, columns: 40, rows: 12 });
  assert.deepEqual(controlsOf(sequence), { a: "T", f: "100", q: "2", C: "1", c: "40", r: "12", i: "77", x: "80", y: "25", w: "80", h: "50" });
  assert.equal(sequence, `\x1b_Ga=T,f=100,q=2,C=1,c=40,r=12,i=77,x=80,y=25,w=80,h=50;AAAA\x1b\\`);
});

test("a large picture is sent once, in chunks, with the controls only in the first", () => {
  const data = "A".repeat(10000);
  const sequence = sourcePlacement(data, { imageId: 5, rect, columns: 40, rows: 12 });
  const chunks = sequence.split("\x1b\\").filter(Boolean);
  assert.equal(chunks.length, 3);
  assert.deepEqual(controlsOf(chunks[0]!), { a: "T", f: "100", q: "2", C: "1", c: "40", r: "12", i: "5", m: "1", x: "80", y: "25", w: "80", h: "50" });
  assert.match(chunks[1]!, /^\x1b_Gm=1;/);
  assert.match(chunks[2]!, /^\x1b_Gm=0;/);
  assert.equal(sequence.match(/a=T/g)?.length, 1, "one transmission");
  assert.equal(chunks.map((c) => c.slice(c.indexOf(";") + 1)).join(""), data);
});

test("every placement transmits its own data: there is no placement-only command that depends on data Pi may have freed", () => {
  for (const id of [1, 2, 3]) assert.doesNotMatch(sourcePlacement("AAAA", { imageId: id, rect, columns: 10, rows: 5 }), /a=p/);
});

test("ids are stable per role and path, and differ between roles and paths", () => {
  let next = 100;
  const ids = new ImageIds(() => next++);
  const zoom = ids.idFor("zoom", "/a.png");
  assert.equal(ids.idFor("zoom", "/a.png"), zoom);
  assert.notEqual(ids.idFor("left", "/a.png"), zoom);
  assert.notEqual(ids.idFor("zoom", "/b.png"), zoom);
  assert.equal(next, 103, "three ids were allocated, the repeat did not allocate");
});

test("deleting by role frees only those ids; with no role it frees every id", () => {
  let next = 10;
  const ids = new ImageIds(() => next++);
  const zoomA = ids.idFor("zoom", "/a.png");
  const zoomB = ids.idFor("zoom", "/b.png");
  const left = ids.idFor("left", "/a.png");
  const right = ids.idFor("right", "/b.png");
  assert.equal(ids.deleteSequence("zoom"), deleteKittyImage(zoomA) + deleteKittyImage(zoomB));
  assert.equal(ids.deleteSequence("left", "right"), deleteKittyImage(left) + deleteKittyImage(right));
  assert.equal(ids.deleteSequence(), [zoomA, zoomB, left, right].map(deleteKittyImage).join(""));
  assert.equal(new ImageIds().deleteSequence(), "");
  assert.match(deleteKittyImage(zoomA), /^\x1b_Ga=d,d=I,i=10,q=2\x1b\\$/);
});

test("random ids from Pi are used when no allocator is given", () => {
  const id = new ImageIds().idFor("zoom", "/a.png");
  assert.ok(Number.isInteger(id) && id > 0 && id <= 0xffffffff);
});
