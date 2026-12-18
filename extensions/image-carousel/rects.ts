/** Pure geometry for zoom and swipe: which part of a picture, in pixels, goes into which cells. */

export interface PixelSize {
  widthPx: number;
  heightPx: number;
}

/** A source rectangle in the picture's own pixels (the Kitty keys `x`, `y`, `w`, `h`). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a terminal cell measures in pixels. */
export interface CellPixels {
  widthPx: number;
  heightPx: number;
}

/** A picture's place in an area, in cells. */
export interface CellRect {
  col: number;
  row: number;
  columns: number;
  rows: number;
}

/** The centre of the visible part, as fractions of the picture's width and height. */
export interface Pan {
  x: number;
  y: number;
}

export type PanDirection = "left" | "right" | "up" | "down";

export const ZOOM_LEVELS = [1, 2, 4] as const;
/** The swipe divider moves in tenths of the width. */
export const SWIPE_TENTHS = 10;
export const CENTERED: Pan = { x: 0.5, y: 0.5 };

/** The zoom level after `zoom` when `z` is pressed: 1x, 2x, 4x, then 1x again. */
export function nextZoom(zoom: number): number {
  return ZOOM_LEVELS[(ZOOM_LEVELS.findIndex((z) => z === zoom) + 1) % ZOOM_LEVELS.length]!;
}

/** The cells a picture of `image` takes when fitted into `maxColumns` × `maxRows`, as Pi's own image component sizes it. */
export function fitCells(image: PixelSize, maxColumns: number, maxRows: number, cell: CellPixels): { columns: number; rows: number } {
  const columns = Math.max(1, Math.floor(maxColumns));
  const rows = Math.max(1, Math.floor(maxRows));
  const scale = Math.min((columns * cell.widthPx) / Math.max(1, image.widthPx), (rows * cell.heightPx) / Math.max(1, image.heightPx));
  return {
    columns: Math.max(1, Math.min(columns, Math.ceil((image.widthPx * scale) / cell.widthPx))),
    rows: Math.max(1, Math.min(rows, Math.ceil((image.heightPx * scale) / cell.heightPx))),
  };
}

/** A `columns` × `rows` picture centred in an area of `areaColumns` × `areaRows` cells. */
export function centerInArea(box: { columns: number; rows: number }, areaColumns: number, areaRows: number): CellRect {
  return { col: Math.max(0, Math.floor((areaColumns - box.columns) / 2)), row: Math.max(0, Math.floor((areaRows - box.rows) / 2)), columns: box.columns, rows: box.rows };
}

/** The pan kept inside the picture: at `zoom` the visible part is 1/zoom of each side and may not pass an edge. */
export function clampPan(pan: Pan, zoom: number): Pan {
  const half = 0.5 / zoom;
  return { x: Math.min(1 - half, Math.max(half, pan.x)), y: Math.min(1 - half, Math.max(half, pan.y)) };
}

/** The pan after one step, a quarter of the visible part, towards `direction`. */
export function panBy(pan: Pan, zoom: number, direction: PanDirection): Pan {
  const step = 1 / (4 * zoom);
  const dx = direction === "left" ? -step : direction === "right" ? step : 0;
  const dy = direction === "up" ? -step : direction === "down" ? step : 0;
  return clampPan({ x: pan.x + dx, y: pan.y + dy }, zoom);
}

/** The part of `image` visible at `zoom` around `pan`, in whole pixels inside the picture. */
export function zoomRect(image: PixelSize, zoom: number, pan: Pan): Rect {
  const w = Math.max(1, Math.round(image.widthPx / zoom));
  const h = Math.max(1, Math.round(image.heightPx / zoom));
  const centre = clampPan(pan, zoom);
  return {
    x: Math.min(image.widthPx - w, Math.max(0, Math.round(centre.x * image.widthPx - w / 2))),
    y: Math.min(image.heightPx - h, Math.max(0, Math.round(centre.y * image.heightPx - h / 2))),
    w,
    h,
  };
}

/** The divider's column inside an area `columns` wide, at `tenths` of the width (clamped to 0..10). */
export function dividerColumn(columns: number, tenths: number): number {
  return Math.round((columns * clampTenths(tenths)) / SWIPE_TENTHS);
}

export function clampTenths(tenths: number): number {
  return Math.min(SWIPE_TENTHS, Math.max(0, tenths));
}

/**
 * The part of a picture placed at `placed` that lies between columns `from` and `to` of the
 * area: its source rectangle and the cells it fills, or undefined when none of it lies there.
 * Swipe shows the first image's part left of the divider and the second's part right of it.
 */
export function clipToColumns(placed: CellRect, image: PixelSize, from: number, to: number): { rect: Rect; col: number; columns: number } | undefined {
  const low = Math.max(placed.col, from);
  const high = Math.min(placed.col + placed.columns, to);
  if (high <= low) return undefined;
  const x = Math.min(image.widthPx - 1, Math.round(((low - placed.col) / placed.columns) * image.widthPx));
  const end = Math.min(image.widthPx, Math.max(x + 1, Math.round(((high - placed.col) / placed.columns) * image.widthPx)));
  return { rect: { x, y: 0, w: end - x, h: image.heightPx }, col: low, columns: high - low };
}
