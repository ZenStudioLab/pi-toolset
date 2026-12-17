import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { fit, hjoin, textBlock, vjoin, type Block } from "./canvas.ts";
import { gridPage, gridRows, MIN_TILE_HEIGHT, MIN_TILE_WIDTH, windowStart, type GridShape } from "./layout.ts";
import { centered, pictureBlock, type PictureCache } from "./picture.ts";

/** What the renderers need to know: the images, the selection and how pictures are drawn. */
export interface LayoutView {
  paths: string[];
  index: number;
  /** First image index of each section; empty when the view has no sections. */
  sectionStarts: number[];
  theme: Theme;
  /** Several images on screen at once need the Kitty graphics protocol. */
  kitty: boolean;
  pictures: PictureCache;
}

/** The selected image, as large as the area allows. */
export function spotlight(view: LayoutView, width: number, height: number): Block | string[] {
  if (view.kitty) return pictureBlock(view.pictures, view.theme, view.index, width, height);
  const pic = view.pictures.sized(view.index, width, height);
  return typeof pic === "string" ? [view.theme.fg("warning", truncateToWidth(pic, width))] : [...pic.render(width)];
}

/** The large image above a row of thumbnails around the selection. */
export function filmstrip(view: LayoutView, width: number, height: number): (Block | string[])[] {
  const thumbH = clamp(Math.floor(height / 4), MIN_TILE_HEIGHT, 9);
  const count = Math.max(1, Math.min(view.paths.length, Math.floor(width / Math.max(MIN_TILE_WIDTH, (thumbH - 2) * 3 + 2))));
  const tileW = Math.floor(width / count);
  const start = windowStart(view.index, view.paths.length, count);
  const strip = hjoin(range(start, start + count).map((i) => tile(view, i, tileW, thumbH)));
  return [spotlight(view, width, height - thumbH), strip];
}

/** The large image beside a column of thumbnails around the selection. */
export function sidebar(view: LayoutView, width: number, height: number): Block {
  const sideW = clamp(Math.round(width * 0.22), 16, 36);
  const thumbH = clamp(Math.round((sideW - 2) / 3) + 2, MIN_TILE_HEIGHT, 10);
  const count = Math.max(1, Math.min(view.paths.length, Math.floor(height / thumbH)));
  const start = windowStart(view.index, view.paths.length, count);
  const column = vjoin(range(start, start + count).map((i) => tile(view, i, sideW, thumbH)));
  return hjoin([pictureBlock(view.pictures, view.theme, view.index, width - sideW - 1, height), textBlock(1, [], height), column]);
}

/**
 * Equal tiles, `shape.columns` per row and `shape.rows` rows per page; the page holds the
 * selection. Each section starts on a new row.
 */
export function grid(view: LayoutView, width: number, height: number, shape: GridShape): Block {
  const { columns, rows } = shape;
  const page = gridPage(gridRows(view.paths.length, columns, view.sectionStarts), view.index, rows).rows;
  const tileW = Math.floor(width / columns);
  const tileH = Math.floor(height / rows);
  const lines: Block[] = [];
  for (let r = 0; r < rows; r++) {
    const row = page[r];
    lines.push(hjoin(Array.from({ length: columns }, (_, c) => (row && c < row.length ? tile(view, row.start + c, tileW, tileH) : textBlock(tileW, [], tileH)))));
  }
  return vjoin(lines);
}

/** A bordered tile: the picture (or, without Kitty, the name) inside, the name on the bottom edge. */
function tile(view: LayoutView, i: number, width: number, height: number): Block {
  const t = view.theme;
  const on = i === view.index;
  const edge = (s: string) => t.fg(on ? "borderAccent" : "borderMuted", s);
  const innerW = Math.max(1, width - 2);
  const innerH = Math.max(1, height - 2);
  const inner = view.kitty ? pictureBlock(view.pictures, t, i, innerW, innerH) : textBlock(innerW, centered(t.fg("muted", basename(view.paths[i]!)), innerW, innerH));
  const label = truncateToWidth(` ${i + 1} ${basename(view.paths[i]!)} `, Math.max(0, innerW - 1), "…");
  const bottom = edge("└─") + t.fg(on ? "accent" : "muted", label) + edge("─".repeat(Math.max(0, innerW - 1 - visibleWidth(label))) + "┘");
  const lines = [edge(`┌${"─".repeat(innerW)}┐`), ...inner.lines.map((l) => edge("│") + l + edge("│")), bottom];
  return { width, lines: lines.map((l) => fit(l, width)), placements: inner.placements.map((p) => ({ ...p, row: p.row + 1, col: p.col + 1 })) };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
}
