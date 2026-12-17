/** Arrangements the carousel can show, like a video call's layouts. */
export const LAYOUTS = ["spotlight", "filmstrip", "sidebar", "grid"] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface GridShape {
  columns: number;
  rows: number;
}

/** Tiles per page when the grid size is chosen automatically. */
export const AUTO_GRID_MAX = 12;
/** Smallest tile, border included, so a tile still shows a recognizable picture and a name. */
export const MIN_TILE_WIDTH = 12;
export const MIN_TILE_HEIGHT = 5;

export function isLayout(value: unknown): value is Layout {
  return typeof value === "string" && (LAYOUTS as readonly string[]).includes(value);
}

export function nextLayout(layout: Layout): Layout {
  return LAYOUTS[(LAYOUTS.indexOf(layout) + 1) % LAYOUTS.length]!;
}

/**
 * The grid for `count` images: the requested columns and rows when given (a missing one is
 * derived from the other), otherwise a near-square grid of up to AUTO_GRID_MAX tiles
 * (2 → 2×1, 4 → 2×2, 6 → 3×2, 9 → 3×3, 12+ → 4×3).
 */
export function gridShape(count: number, requested: Partial<GridShape> = {}): GridShape {
  const n = Math.max(1, count);
  const { columns, rows } = requested;
  if (columns && rows) return { columns, rows };
  if (columns) return { columns, rows: Math.ceil(Math.min(n, columns * columns) / columns) };
  if (rows) return { columns: Math.ceil(Math.min(n, rows * rows) / rows), rows };
  const k = Math.min(n, AUTO_GRID_MAX);
  const c = Math.ceil(Math.sqrt(k));
  return { columns: c, rows: Math.ceil(k / c) };
}

/** Shrinks a grid until every tile fits the given area (in terminal cells). */
export function fitGrid(shape: GridShape, width: number, height: number): GridShape {
  return {
    columns: Math.max(1, Math.min(shape.columns, Math.floor(width / MIN_TILE_WIDTH))),
    rows: Math.max(1, Math.min(shape.rows, Math.floor(height / MIN_TILE_HEIGHT))),
  };
}

export type Direction = "left" | "right" | "up" | "down";

/**
 * The image selected after one arrow press in a grid. Left/right step one image and wrap around
 * the whole list; up/down step one grid row and stop at the first and last image. Pages follow
 * the selection, so moving past a page's last tile shows the next page.
 */
export function moveInGrid(index: number, count: number, columns: number, direction: Direction): number {
  if (count <= 0) return 0;
  switch (direction) {
    case "left":
      return (index - 1 + count) % count;
    case "right":
      return (index + 1) % count;
    case "up":
      return index - columns >= 0 ? index - columns : index;
    case "down":
      return index + columns < count ? index + columns : index;
  }
}

/** First index of a window of `visible` items that keeps `index` near its middle. */
export function windowStart(index: number, count: number, visible: number): number {
  return Math.max(0, Math.min(index - Math.floor(visible / 2), count - visible));
}

/** First index of the grid page that holds `index`. */
export function pageStart(index: number, perPage: number): number {
  return Math.floor(index / Math.max(1, perPage)) * Math.max(1, perPage);
}
