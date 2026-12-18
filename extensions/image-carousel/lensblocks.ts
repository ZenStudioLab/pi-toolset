import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCellDimensions } from "@earendil-works/pi-tui";
import { textBlock, type Block } from "./canvas.ts";
import { sourcePlacement, type ImageIds } from "./kitty.ts";
import { pictureBlock, type PictureCache } from "./picture.ts";
import { centerInArea, clipToColumns, dividerColumn, fitCells, zoomRect, type Pan } from "./rects.ts";

/** What zoom and swipe need to draw a picture: where its data comes from and which Kitty ids it may use. */
export interface LensTools {
  pictures: PictureCache;
  ids: ImageIds;
  theme: Theme;
}

/** Image `i`, `path` on screen, magnified `zoom` times around `pan`, as one Kitty placement of its source rectangle. */
export function zoomedBlock(tools: LensTools, i: number, path: string, width: number, height: number, zoom: number, pan: Pan): Block {
  const size = tools.pictures.pixels(i);
  const file = tools.pictures.file(i);
  if (!size || typeof file === "string") return pictureBlock(tools.pictures, tools.theme, i, width, height);
  const rect = zoomRect(size, zoom, pan);
  const box = fitCells({ widthPx: rect.w, heightPx: rect.h }, width, height, getCellDimensions());
  const at = centerInArea(box, width, height);
  const area = textBlock(width, [], height);
  area.placements.push({ row: at.row, col: at.col, rows: box.rows, sequence: sourcePlacement(file.data, { imageId: tools.ids.idFor("zoom", path), rect, columns: box.columns, rows: box.rows }) });
  return area;
}

/**
 * Two images drawn across the whole area: the first up to the divider, the second from it on.
 * Each is fitted to the area on its own and cut at the divider column, so a pair of different
 * shapes still lines up at the divider. The divider sits `tenths` of the way across the columns
 * the two pictures cover, not the whole area, so 70% shows 70% of a picture narrower than the area.
 */
export function swipeBlock(tools: LensTools, images: [{ index: number; path: string }, { index: number; path: string }], width: number, height: number, tenths: number): Block {
  const area = textBlock(width, [], height);
  const placed = images.map((image) => {
    const size = tools.pictures.pixels(image.index);
    const file = tools.pictures.file(image.index);
    if (!size || typeof file === "string") return undefined;
    return { size, file, at: centerInArea(fitCells(size, width, height, getCellDimensions()), width, height) };
  });
  const shown = placed.filter((p) => p !== undefined);
  const start = shown.length ? Math.min(...shown.map((p) => p.at.col)) : 0;
  const end = shown.length ? Math.max(...shown.map((p) => p.at.col + p.at.columns)) : width;
  const divider = start + dividerColumn(end - start, tenths);
  const parts = [
    { ...images[0], placed: placed[0], role: "left", from: 0, to: divider },
    { ...images[1], placed: placed[1], role: "right", from: divider, to: width },
  ];
  for (const part of parts) {
    if (!part.placed) continue;
    const { size, file, at } = part.placed;
    const clip = clipToColumns(at, size, part.from, part.to);
    if (!clip) continue;
    area.placements.push({ row: at.row, col: clip.col, rows: at.rows, sequence: sourcePlacement(file.data, { imageId: tools.ids.idFor(part.role, part.path), rect: clip.rect, columns: clip.columns, rows: at.rows }) });
  }
  return area;
}
