/** Arrangements the carousel can show, like a video call's layouts. */
export const LAYOUTS = ["spotlight", "filmstrip", "sidebar", "grid", "compare"] as const;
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

export function previousLayout(layout: Layout): Layout {
  return LAYOUTS[(LAYOUTS.indexOf(layout) + LAYOUTS.length - 1) % LAYOUTS.length]!;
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

/** One row of grid tiles: `length` images from `start`; `section` is set on the first row of a section. */
export interface GridRow {
  start: number;
  length: number;
  section?: number;
}

/**
 * Grid rows for `count` images, `columns` per row. Each section (given by the index of its first
 * image) starts a new row, so a row never mixes sections; with no sections the rows are plain.
 */
export function gridRows(count: number, columns: number, sectionStarts: number[] = []): GridRow[] {
  const per = Math.max(1, columns);
  const starts = sectionStarts.length ? sectionStarts : [0];
  const rows: GridRow[] = [];
  starts.forEach((from, s) => {
    const to = s + 1 < starts.length ? starts[s + 1]! : count;
    for (let i = from; i < to; i += per) rows.push({ start: i, length: Math.min(per, to - i), ...(i === from && sectionStarts.length ? { section: s } : {}) });
  });
  return rows;
}

/** Index of the row that holds image `index`. */
export function rowOf(rows: GridRow[], index: number): number {
  const at = rows.findIndex((r) => index >= r.start && index < r.start + r.length);
  return at < 0 ? 0 : at;
}

/** The rows of the page (`rowsPerPage` rows each) that holds image `index`, and the page number and count. */
export function gridPage(rows: GridRow[], index: number, rowsPerPage: number): { rows: GridRow[]; page: number; pages: number } {
  const per = Math.max(1, rowsPerPage);
  const page = Math.floor(rowOf(rows, index) / per);
  return { rows: rows.slice(page * per, page * per + per), page, pages: Math.max(1, Math.ceil(rows.length / per)) };
}

/**
 * The image selected after one arrow press in a grid. Left/right step one image and wrap around
 * the whole list; up/down step one grid row and stop at the first and last image. Pages follow
 * the selection, so moving past a page's last tile shows the next page. With `sectionStarts`
 * (two or more sections) up/down follow the sectioned rows and land on the nearest tile of a
 * shorter row.
 */
export function moveInGrid(index: number, count: number, columns: number, direction: Direction, sectionStarts: number[] = []): number {
  if (count <= 0) return 0;
  switch (direction) {
    case "left":
      return (index - 1 + count) % count;
    case "right":
      return (index + 1) % count;
    case "up":
    case "down": {
      if (sectionStarts.length > 1) {
        const rows = gridRows(count, columns, sectionStarts);
        const at = rowOf(rows, index);
        const target = rows[at + (direction === "up" ? -1 : 1)];
        return target ? target.start + Math.min(index - rows[at]!.start, target.length - 1) : index;
      }
      const next = direction === "up" ? index - columns : index + columns;
      return next >= 0 && next < count ? next : index;
    }
  }
}

/**
 * The image selected after PgUp (-1) or PgDn (1): one page of tiles away, or the first tile of the
 * neighbouring page when sections vary the rows.
 */
export function pageTarget(count: number, shape: GridShape, index: number, step: number, sectionStarts: number[] = []): number {
  if (sectionStarts.length < 2) {
    const per = shape.columns * shape.rows;
    return step < 0 ? Math.max(0, index - per) : Math.min(count - 1, index + per);
  }
  const rows = gridRows(count, shape.columns, sectionStarts);
  const target = Math.max(0, Math.min(Math.ceil(rows.length / shape.rows) - 1, Math.floor(rowOf(rows, index) / shape.rows) + Math.sign(step)));
  return rows[target * shape.rows]!.start;
}

/** First index of a window of `visible` items that keeps `index` near its middle. */
export function windowStart(index: number, count: number, visible: number): number {
  return Math.max(0, Math.min(index - Math.floor(visible / 2), count - visible));
}

/** First index of the grid page that holds `index`. */
export function pageStart(index: number, perPage: number): number {
  return Math.floor(index / Math.max(1, perPage)) * Math.max(1, perPage);
}
