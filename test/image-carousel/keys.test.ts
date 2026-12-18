import assert from "node:assert/strict";
import { test } from "node:test";
import { keyAction, LAYOUT_LETTERS, type CarouselAction, type KeyState } from "../../extensions/image-carousel/keys.ts";
import { LAYOUTS, type Layout } from "../../extensions/image-carousel/layout.ts";

const LEFT = "\x1b[D";
const RIGHT = "\x1b[C";
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const HOME = "\x1b[H";
const END = "\x1b[F";
const PAGE_UP = "\x1b[5~";
const PAGE_DOWN = "\x1b[6~";
const SHIFT_TAB = "\x1b[Z";

const stateOf = (layout: Layout, extra: Partial<KeyState> = {}): KeyState => ({ layout, actions: false, layoutPicker: false, zoomed: false, swiping: false, ...extra });
const press = (key: string, layout: Layout, extra: Partial<KeyState> = {}): CarouselAction | undefined => keyAction(key, stateOf(layout, extra));

for (const layout of LAYOUTS) {
  test(`${layout}: Left/Right and h/l move, Home/End jump`, () => {
    assert.deepEqual(press(LEFT, layout), { type: "move", direction: "left" });
    assert.deepEqual(press("h", layout), { type: "move", direction: "left" });
    assert.deepEqual(press(RIGHT, layout), { type: "move", direction: "right" });
    assert.deepEqual(press("l", layout), { type: "move", direction: "right" });
    assert.deepEqual(press(HOME, layout), { type: "first" });
    assert.deepEqual(press(END, layout), { type: "last" });
  });

  test(`${layout}: Up/Down and k/j move only in the grid and the sidebar`, () => {
    const vertical = layout === "grid" || layout === "sidebar";
    for (const [key, direction] of [[UP, "up"], ["k", "up"], [DOWN, "down"], ["j", "down"]] as const) {
      assert.deepEqual(press(key, layout), vertical ? { type: "move", direction } : undefined, `${key} in ${layout}`);
    }
  });

  test(`${layout}: PgUp/PgDn page only in the grid, and +, = and - resize only there`, () => {
    const grid = layout === "grid";
    assert.deepEqual(press(PAGE_UP, layout), grid ? { type: "page", step: -1 } : undefined);
    assert.deepEqual(press(PAGE_DOWN, layout), grid ? { type: "page", step: 1 } : undefined);
    assert.deepEqual(press("+", layout), grid ? { type: "resizeGrid", step: 1 } : undefined);
    assert.deepEqual(press("=", layout), grid ? { type: "resizeGrid", step: 1 } : undefined);
    assert.deepEqual(press("-", layout), grid ? { type: "resizeGrid", step: -1 } : undefined);
  });

  test(`${layout}: marks, layouts, query, save and close keys work`, () => {
    assert.deepEqual(press("p", layout), { type: "pick" });
    assert.deepEqual(press("x", layout), { type: "reject" });
    assert.deepEqual(press(" ", layout), { type: "select" });
    assert.deepEqual(press("0", layout), { type: "stars", value: 0 });
    assert.deepEqual(press("\t", layout), { type: "nextLayout" });
    assert.deepEqual(press(SHIFT_TAB, layout), { type: "previousLayout" });
    assert.deepEqual(press("v", layout), { type: "layoutPicker" });
    assert.deepEqual(press("/", layout), { type: "query" });
    assert.deepEqual(press("S", layout), { type: "save" });
    assert.deepEqual(press("\x1b", layout), { type: "close" });
    assert.deepEqual(press("q", layout), { type: "close" });
  });

  test(`${layout}: digits 1-5 are star ratings, never layout switches`, () => {
    for (const digit of [1, 2, 3, 4, 5]) assert.deepEqual(press(String(digit), layout), { type: "stars", value: digit });
    assert.equal(press("6", layout), undefined);
    assert.equal(press("9", layout), undefined);
  });

  test(`${layout}: Enter opens the action menu when actions exist`, () => {
    assert.deepEqual(press("\r", layout, { actions: true }), { type: "actionMenu" });
  });

  test(`${layout}: after v, each layout letter chooses its layout and any other key cancels`, () => {
    for (const target of LAYOUTS) assert.deepEqual(press(LAYOUT_LETTERS[target], layout, { layoutPicker: true }), { type: "layout", layout: target });
    for (const other of ["z", "\x1b", "\r", "q", "p", LEFT, "1"]) assert.deepEqual(press(other, layout, { layoutPicker: true }), { type: "cancelLayoutPicker" }, `${JSON.stringify(other)} cancels`);
  });
}

test("Enter without actions opens the tile in spotlight in the grid and does nothing elsewhere", () => {
  assert.deepEqual(press("\r", "grid"), { type: "layout", layout: "spotlight" });
  for (const layout of ["spotlight", "filmstrip", "sidebar"] as const) assert.equal(press("\r", layout), undefined, `Enter in ${layout}`);
});

test("Enter with actions opens the menu even in the grid, where it would otherwise spotlight", () => {
  assert.deepEqual(press("\r", "grid", { actions: true }), { type: "actionMenu" });
});

test("layout letters are unique and v s is spotlight while v b is sidebar", () => {
  assert.equal(new Set(Object.values(LAYOUT_LETTERS)).size, LAYOUTS.length);
  assert.equal(LAYOUT_LETTERS.spotlight, "s");
  assert.equal(LAYOUT_LETTERS.filmstrip, "f");
  assert.equal(LAYOUT_LETTERS.sidebar, "b");
  assert.equal(LAYOUT_LETTERS.grid, "g");
});

test("keys with no meaning return nothing", () => {
  for (const key of ["a", "m", "Z", "\x01"]) assert.equal(press(key, "grid"), undefined, JSON.stringify(key));
});

const ZOOM_LAYOUTS = ["spotlight", "filmstrip", "sidebar"] as const;

test("z cycles the zoom only in the layouts with one large image, and w swipes only in compare", () => {
  for (const layout of LAYOUTS) {
    assert.deepEqual(press("z", layout), (ZOOM_LAYOUTS as readonly string[]).includes(layout) ? { type: "zoom" } : undefined, `z in ${layout}`);
    assert.deepEqual(press("w", layout), layout === "compare" ? { type: "swipe" } : undefined, `w in ${layout}`);
  }
});

test("i, o and y toggle the info line, open the file and copy its path in every layout and state", () => {
  for (const layout of LAYOUTS) {
    for (const extra of [{}, { zoomed: true }, { swiping: true }]) {
      assert.deepEqual(press("i", layout, extra), { type: "info" });
      assert.deepEqual(press("o", layout, extra), { type: "open" });
      assert.deepEqual(press("y", layout, extra), { type: "copy" });
    }
  }
});

test("while zoomed the arrows and h/j/k/l pan, also where they would not move", () => {
  for (const layout of ZOOM_LAYOUTS) {
    for (const [key, direction] of [[LEFT, "left"], ["h", "left"], [RIGHT, "right"], ["l", "right"], [UP, "up"], ["k", "up"], [DOWN, "down"], ["j", "down"]] as const) {
      assert.deepEqual(press(key, layout, { zoomed: true }), { type: "pan", direction }, `${key} in zoomed ${layout}`);
    }
  }
});

test("while zoomed the other keys keep their meaning, z cycles on, and Escape and q leave the zoom", () => {
  assert.deepEqual(press(HOME, "spotlight", { zoomed: true }), { type: "first" });
  assert.deepEqual(press("\t", "spotlight", { zoomed: true }), { type: "nextLayout" });
  assert.deepEqual(press("z", "spotlight", { zoomed: true }), { type: "zoom" });
  assert.deepEqual(press("p", "spotlight", { zoomed: true }), { type: "pick" });
  assert.deepEqual(press("\x1b", "spotlight", { zoomed: true }), { type: "leave" });
  assert.deepEqual(press("q", "spotlight", { zoomed: true }), { type: "leave" });
});

test("while swiping Left/Right and h/l move the divider one step, w and Escape leave, and Up/Down do nothing", () => {
  const swiping = { swiping: true };
  assert.deepEqual(press(LEFT, "compare", swiping), { type: "divider", step: -1 });
  assert.deepEqual(press("h", "compare", swiping), { type: "divider", step: -1 });
  assert.deepEqual(press(RIGHT, "compare", swiping), { type: "divider", step: 1 });
  assert.deepEqual(press("l", "compare", swiping), { type: "divider", step: 1 });
  assert.equal(press(UP, "compare", swiping), undefined);
  assert.deepEqual(press("w", "compare", swiping), { type: "swipe" });
  assert.deepEqual(press("\x1b", "compare", swiping), { type: "leave" });
  assert.deepEqual(press("q", "compare", swiping), { type: "leave" });
});

test("in compare, side by side, Left and Right move through the images or pairs and Escape closes", () => {
  assert.deepEqual(press(LEFT, "compare"), { type: "move", direction: "left" });
  assert.deepEqual(press(RIGHT, "compare"), { type: "move", direction: "right" });
  assert.deepEqual(press("\x1b", "compare"), { type: "close" });
});

test("the compare layout is chosen with v then c", () => {
  assert.equal(LAYOUT_LETTERS.compare, "c");
  assert.deepEqual(press("c", "spotlight", { layoutPicker: true }), { type: "layout", layout: "compare" });
});
