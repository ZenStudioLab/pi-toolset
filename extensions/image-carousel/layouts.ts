import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { fit, hjoin, textBlock, vjoin, type Block } from "./canvas.ts";
import { gridPage, gridRows, MIN_TILE_HEIGHT, MIN_TILE_WIDTH, windowStart, type GridShape, type Layout } from "./layout.ts";
import { compare, type ComparedImages } from "./compare.ts";
import type { ImageIds } from "./kitty.ts";
import { zoomedBlock } from "./lensblocks.ts";
import { centered, pictureBlock, type PictureCache } from "./picture.ts";
import type { Pan } from "./rects.ts";
import { markBadge } from "./marks.ts";
import type { MarkLookup, Section } from "./query.ts";

/** What zoom, swipe and compare change about how pictures are drawn. */
export interface LensView {
  /** Kitty ids for the pictures drawn as source rectangles. */
  ids: ImageIds;
  /** The large image's magnification (1 is the whole picture) and the centre of the visible part. */
  zoom: number;
  pan: Pan;
  /** The images of the compare layout; `swipe` is the divider in tenths while swiping. */
  compare: ComparedImages & { swipe?: number };
}

/** What the renderers need to know: the images, the selection and how pictures are drawn. */
export interface LayoutView {
  paths: string[];
  index: number;
  /** The view's sections; empty when it has none. */
  sections: Section[];
  theme: Theme;
  /** Several images on screen at once need the Kitty graphics protocol. */
  kitty: boolean;
  pictures: PictureCache;
  marks: MarkLookup;
  /** Captions by path. */
  captions: ReadonlyMap<string, string>;
  lens: LensView;
}

/**
 * The selected image, as large as the area allows. When any image has a caption, the last line
 * is kept for the selected image's caption, so the picture does not change size between images.
 */
export function spotlight(view: LayoutView, width: number, height: number): Block | string[] {
  if (view.kitty) return pictureWithCaption(view, width, height);
  const captioned = view.captions.size > 0;
  const caption = captioned ? [captionLine(view, view.index, width)] : [];
  const pic = view.pictures.sized(view.index, width, Math.max(1, height - caption.length));
  return typeof pic === "string" ? [view.theme.fg("warning", truncateToWidth(pic, width)), ...caption] : [...pic.render(width), ...caption];
}

/** The selected picture as a Kitty placement, with the caption line under it when captions are in use. */
function pictureWithCaption(view: LayoutView, width: number, height: number): Block {
  if (!view.captions.size) return largePicture(view, width, height);
  return vjoin([largePicture(view, width, Math.max(1, height - 1)), textBlock(width, [captionLine(view, view.index, width)])]);
}

/** The selected picture whole, or the part of it a zoom shows. */
function largePicture(view: LayoutView, width: number, height: number): Block {
  const { zoom, pan, ids } = view.lens;
  if (zoom > 1) return zoomedBlock({ pictures: view.pictures, ids, theme: view.theme }, view.index, view.paths[view.index]!, width, height, zoom, pan);
  return pictureBlock(view.pictures, view.theme, view.index, width, height);
}

/** The caption of image `i` on one line, cut to `width`; empty when it has none. */
function captionLine(view: LayoutView, i: number, width: number): string {
  const text = view.captions.get(view.paths[i]!);
  return text ? view.theme.fg("muted", truncateToWidth(text, width, "…")) : "";
}

/** The images of `layout` between the header and the lines under them, `height` rows in all. */
export function drawLayout(layout: Layout, view: LayoutView, width: number, height: number, shape: GridShape): (Block | string[])[] {
  switch (layout) {
    case "spotlight": {
      const bar = view.paths.length > 1;
      return [spotlight(view, width, height - (bar ? 1 : 0)), ...(bar ? [[truncateToWidth(dotBar(view), width)]] : [])];
    }
    case "filmstrip":
      return filmstrip(view, width, height);
    case "sidebar":
      return view.kitty ? [sidebar(view, width, height)] : filmstrip(view, width, height);
    case "grid":
      return [grid(view, width, height, shape)];
    case "compare":
      return [compare(view, width, height)];
  }
}

const MAX_DOTS = 60;

/** One dot per image (a window of them for long lists), the selected one filled. */
export function dotBar(view: LayoutView): string {
  const n = view.paths.length;
  const start = n <= MAX_DOTS ? 0 : windowStart(view.index, n, MAX_DOTS);
  let out = "";
  for (let i = start; i < Math.min(n, start + MAX_DOTS); i++) out += i === view.index ? view.theme.fg("accent", "●") : view.theme.fg("dim", "○");
  return out;
}

/** The large image above a row of thumbnails around the selection. */
export function filmstrip(view: LayoutView, width: number, height: number): (Block | string[])[] {
  const thumbH = clamp(Math.floor(height / 4), MIN_TILE_HEIGHT, 9);
  const count = Math.max(1, Math.min(view.paths.length, Math.floor(width / Math.max(MIN_TILE_WIDTH, (thumbH - 2) * 3 + 2))));
  const tileW = Math.floor(width / count);
  const start = windowStart(view.index, view.paths.length, count);
  const strip = hjoin(range(start, start + count).map((i) => tile(view, i, tileW, thumbH, sectionStartingAt(view, i))));
  return [spotlight(view, width, height - thumbH), strip];
}

/** The large image beside a column of thumbnails around the selection. */
export function sidebar(view: LayoutView, width: number, height: number): Block {
  const sideW = clamp(Math.round(width * 0.22), 16, 36);
  const thumbH = clamp(Math.round((sideW - 2) / 3) + 2, MIN_TILE_HEIGHT, 10);
  const count = Math.max(1, Math.min(view.paths.length, Math.floor(height / thumbH)));
  const start = windowStart(view.index, view.paths.length, count);
  const column = vjoin(range(start, start + count).map((i) => tile(view, i, sideW, thumbH, sectionStartingAt(view, i))));
  const main = pictureWithCaption(view, width - sideW - 1, height);
  return hjoin([main, textBlock(1, [], height), column]);
}

/**
 * Equal tiles, `shape.columns` per row and `shape.rows` rows per page; the page holds the
 * selection. Each section starts on a new row, under a one-line heading that takes a line from
 * the tiles' height.
 */
export function grid(view: LayoutView, width: number, height: number, shape: GridShape): Block {
  const { columns, rows } = shape;
  const page = gridPage(gridRows(view.paths.length, columns, view.sections.map((s) => s.start)), view.index, rows).rows;
  const tileW = Math.floor(width / columns);
  const tileH = Math.floor((height - page.filter((r) => r.section !== undefined).length) / rows);
  const lines: Block[] = [];
  for (let r = 0; r < rows; r++) {
    const row = page[r];
    const section = row?.section === undefined ? undefined : view.sections[row.section];
    if (section) lines.push(textBlock(tileW * columns, [sectionHeading(view.theme, section, tileW * columns)]));
    lines.push(hjoin(Array.from({ length: columns }, (_, c) => (row && c < row.length ? tile(view, row.start + c, tileW, tileH) : textBlock(tileW, [], tileH)))));
  }
  return vjoin(lines);
}

/** A one-line heading for a section of the grid: its title and image count on a rule. */
export function sectionHeading(theme: Theme, section: Section, width: number): string {
  const label = truncateToWidth(` ${section.title} · ${section.count} `, Math.max(0, width - 3), "…");
  return fit(theme.fg("dim", "──") + theme.fg("accent", label) + theme.fg("dim", "─".repeat(Math.max(0, width - 2 - visibleWidth(label)))), width);
}

/** The section that begins at image `i`, if the view has sections. */
function sectionStartingAt(view: LayoutView, i: number): Section | undefined {
  return view.sections.find((s) => s.start === i);
}

/**
 * A bordered tile: the picture (or, without Kitty, the name) inside, the caption (else the name) on
 * the bottom edge and the image's marks at the right end of the top edge. A tile that begins
 * `section` carries a marker with its title at the left end of the top edge.
 */
function tile(view: LayoutView, i: number, width: number, height: number, section?: Section): Block {
  const t = view.theme;
  const on = i === view.index;
  const edge = (s: string) => t.fg(on ? "borderAccent" : "borderMuted", s);
  const innerW = Math.max(1, width - 2);
  const innerH = Math.max(1, height - 2);
  const inner = view.kitty ? pictureBlock(view.pictures, t, i, innerW, innerH) : textBlock(innerW, centered(t.fg("muted", basename(view.paths[i]!)), innerW, innerH));
  const label = truncateToWidth(` ${i + 1} ${view.captions.get(view.paths[i]!) ?? basename(view.paths[i]!)} `, Math.max(0, innerW - 1), "…");
  const bottom = edge("└─") + t.fg(on ? "accent" : "muted", label) + edge("─".repeat(Math.max(0, innerW - 1 - visibleWidth(label))) + "┘");
  const badge = markBadge(view.marks, view.paths[i]!);
  const badgeText = badge ? truncateToWidth(` ${badge} `, innerW, "") : "";
  const mark = section ? truncateToWidth(`▌${section.title} `, Math.max(0, innerW - visibleWidth(badgeText)), "…") : "";
  const top = edge("┌") + t.fg("accent", mark) + edge("─".repeat(Math.max(0, innerW - visibleWidth(mark) - visibleWidth(badgeText)))) + t.fg("warning", badgeText) + edge("┐");
  const lines = [top, ...inner.lines.map((l) => edge("│") + l + edge("│")), bottom];
  return { width, lines: lines.map((l) => fit(l, width)), placements: inner.placements.map((p) => ({ ...p, row: p.row + 1, col: p.col + 1 })) };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
}
