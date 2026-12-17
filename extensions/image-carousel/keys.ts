import { Key, matchesKey } from "@earendil-works/pi-tui";
import { LAYOUTS, type Direction, type Layout } from "./layout.ts";

/** What a key press asks the carousel to do. */
export type CarouselAction =
  | { type: "move"; direction: Direction }
  | { type: "first" }
  | { type: "last" }
  | { type: "page"; step: -1 | 1 }
  | { type: "layout"; layout: Layout }
  | { type: "nextLayout" }
  | { type: "resizeGrid"; step: -1 | 1 }
  | { type: "query" }
  | { type: "save" }
  | { type: "close" };

/** The action for the key `data` in `layout`, or undefined when the key does nothing there. */
export function keyAction(data: string, layout: Layout): CarouselAction | undefined {
  const grid = layout === "grid";
  if (matchesKey(data, Key.left) || data === "h") return { type: "move", direction: "left" };
  if (matchesKey(data, Key.right) || data === "l") return { type: "move", direction: "right" };
  if ((matchesKey(data, Key.up) || data === "k") && (grid || layout === "sidebar")) return { type: "move", direction: "up" };
  if ((matchesKey(data, Key.down) || data === "j") && (grid || layout === "sidebar")) return { type: "move", direction: "down" };
  if (matchesKey(data, Key.home)) return { type: "first" };
  if (matchesKey(data, Key.end)) return { type: "last" };
  if (grid && matchesKey(data, Key.pageUp)) return { type: "page", step: -1 };
  if (grid && matchesKey(data, Key.pageDown)) return { type: "page", step: 1 };
  if (grid && matchesKey(data, Key.enter)) return { type: "layout", layout: "spotlight" };
  if (data >= "1" && data <= String(LAYOUTS.length)) return { type: "layout", layout: LAYOUTS[Number(data) - 1]! };
  if (matchesKey(data, Key.tab)) return { type: "nextLayout" };
  if (grid && (data === "+" || data === "=")) return { type: "resizeGrid", step: 1 };
  if (grid && data === "-") return { type: "resizeGrid", step: -1 };
  if (data === "/") return { type: "query" };
  if (data === "S") return { type: "save" };
  if (matchesKey(data, Key.escape) || matchesKey(data, Key.enter) || data === "q") return { type: "close" };
  return undefined;
}
