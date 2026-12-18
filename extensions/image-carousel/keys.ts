import { Key, matchesKey } from "@earendil-works/pi-tui";
import type { Direction, Layout } from "./layout.ts";

/** What a key press asks the carousel to do. */
export type CarouselAction =
  | { type: "move"; direction: Direction }
  | { type: "first" }
  | { type: "last" }
  | { type: "page"; step: -1 | 1 }
  | { type: "layout"; layout: Layout }
  | { type: "nextLayout" }
  | { type: "previousLayout" }
  | { type: "layoutPicker" }
  | { type: "cancelLayoutPicker" }
  | { type: "resizeGrid"; step: -1 | 1 }
  | { type: "pick" }
  | { type: "reject" }
  | { type: "stars"; value: number }
  | { type: "select" }
  | { type: "actionMenu" }
  | { type: "query" }
  | { type: "save" }
  | { type: "zoom" }
  | { type: "pan"; direction: Direction }
  | { type: "swipe" }
  | { type: "divider"; step: -1 | 1 }
  | { type: "info" }
  | { type: "open" }
  | { type: "copy" }
  /** Esc or `q` while zoomed or swiping: leave that first instead of closing. */
  | { type: "leave" }
  | { type: "close" };

/** What decides a key's meaning besides the key itself. */
export interface KeyState {
  layout: Layout;
  /** The agent gave actions, so Enter opens their menu. */
  actions: boolean;
  /** `v` was pressed: the next key names a layout. */
  layoutPicker: boolean;
  /** The large image is magnified: arrows and h/j/k/l pan. */
  zoomed: boolean;
  /** Compare is drawing a swipe: Left and Right move the divider. */
  swiping: boolean;
}

/** The key after `v` for each layout (`s` is taken by spotlight, so sidebar uses `b`). */
export const LAYOUT_LETTERS: Readonly<Record<Layout, string>> = { spotlight: "s", filmstrip: "f", sidebar: "b", grid: "g", compare: "c" };

/**
 * The action for the key `data` in `state`, or undefined when the key does nothing there. While the
 * layout picker is open every key is taken by it: a layout letter chooses, any other key cancels.
 */
export function keyAction(data: string, state: KeyState): CarouselAction | undefined {
  const { layout } = state;
  if (state.layoutPicker) {
    const chosen = (Object.keys(LAYOUT_LETTERS) as Layout[]).find((l) => LAYOUT_LETTERS[l] === data);
    return chosen ? { type: "layout", layout: chosen } : { type: "cancelLayoutPicker" };
  }
  const grid = layout === "grid";
  const vertical = grid || layout === "sidebar";
  const arrow = panDirection(data);
  if (state.zoomed && arrow) return { type: "pan", direction: arrow };
  if (state.swiping && (arrow === "left" || arrow === "right")) return { type: "divider", step: arrow === "left" ? -1 : 1 };
  if (matchesKey(data, Key.left) || data === "h") return { type: "move", direction: "left" };
  if (matchesKey(data, Key.right) || data === "l") return { type: "move", direction: "right" };
  if ((matchesKey(data, Key.up) || data === "k") && vertical) return { type: "move", direction: "up" };
  if ((matchesKey(data, Key.down) || data === "j") && vertical) return { type: "move", direction: "down" };
  if (matchesKey(data, Key.home)) return { type: "first" };
  if (matchesKey(data, Key.end)) return { type: "last" };
  if (grid && matchesKey(data, Key.pageUp)) return { type: "page", step: -1 };
  if (grid && matchesKey(data, Key.pageDown)) return { type: "page", step: 1 };
  if (matchesKey(data, Key.shift("tab"))) return { type: "previousLayout" };
  if (matchesKey(data, Key.tab)) return { type: "nextLayout" };
  if (data === "v") return { type: "layoutPicker" };
  if (data === "p") return { type: "pick" };
  if (data === "x") return { type: "reject" };
  if (data >= "0" && data <= "5" && data.length === 1) return { type: "stars", value: Number(data) };
  if (data === " ") return { type: "select" };
  if (matchesKey(data, Key.enter)) return state.actions ? { type: "actionMenu" } : grid ? { type: "layout", layout: "spotlight" } : undefined;
  if (grid && (data === "+" || data === "=")) return { type: "resizeGrid", step: 1 };
  if (grid && data === "-") return { type: "resizeGrid", step: -1 };
  if (data === "/") return { type: "query" };
  if (data === "S") return { type: "save" };
  if (data === "z" && ZOOM_LAYOUTS.includes(layout)) return { type: "zoom" };
  if (data === "w" && layout === "compare") return { type: "swipe" };
  if (data === "i") return { type: "info" };
  if (data === "o") return { type: "open" };
  if (data === "y") return { type: "copy" };
  if (matchesKey(data, Key.escape) || data === "q") return state.zoomed || state.swiping ? { type: "leave" } : { type: "close" };
  return undefined;
}

/** Layouts with one large image, which `z` magnifies. */
const ZOOM_LAYOUTS: readonly Layout[] = ["spotlight", "filmstrip", "sidebar"];

function panDirection(data: string): Direction | undefined {
  if (matchesKey(data, Key.left) || data === "h") return "left";
  if (matchesKey(data, Key.right) || data === "l") return "right";
  if (matchesKey(data, Key.up) || data === "k") return "up";
  if (matchesKey(data, Key.down) || data === "j") return "down";
  return undefined;
}
