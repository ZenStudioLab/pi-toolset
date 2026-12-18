import { basename } from "node:path";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { fit, hjoin, textBlock, vjoin, type Block } from "./canvas.ts";
import type { LayoutView } from "./layouts.ts";
import { swipeBlock } from "./lensblocks.ts";
import { centered, pictureBlock } from "./picture.ts";

/** The images the compare layout shows: indices into the shown list; `right` is missing with a single image. */
export interface ComparedImages {
  left: number;
  right?: number;
}

/**
 * The images of `pairs` (path pairs) that are both shown, as indices into `paths`; a pair with an
 * image the view hides is skipped.
 */
export function shownPairs(paths: string[], pairs: readonly (readonly [string, string])[]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of pairs) {
    const left = paths.indexOf(a);
    const right = paths.indexOf(b);
    if (left >= 0 && right >= 0) out.push([left, right]);
  }
  return out;
}

/** The image after `index`, wrapping; undefined with a single image. */
export function nextImage(index: number, count: number): number | undefined {
  return count > 1 ? (index + 1) % count : undefined;
}

/**
 * Two images at the same height, each with its file name above it (and its caption below when any
 * image has one), or, while swiping, one picture cut at the divider with the names and the
 * divider's place on the line above. Swipe is drawn only when both pictures can be cut.
 */
export function compare(view: LayoutView, width: number, height: number): Block {
  const { left, right, swipe } = view.lens.compare;
  if (swipe !== undefined && view.kitty && right !== undefined && view.pictures.pixels(left) && view.pictures.pixels(right)) {
    const names = [left, right].map((i) => basename(view.paths[i]!));
    const label = `◀ ${names[0]}  ${swipe * 10}%  ${names[1]} ▶`;
    const picture = swipeBlock({ pictures: view.pictures, ids: view.lens.ids, theme: view.theme }, [{ index: left, path: view.paths[left]! }, { index: right, path: view.paths[right]! }], width, Math.max(1, height - 1), swipe);
    return vjoin([textBlock(width, [centeredLine(view.theme.fg("accent", truncateToWidth(label, width, "…")), width)]), picture]);
  }
  const paneW = Math.floor((width - 1) / 2);
  return hjoin([pane(view, left, paneW, height), textBlock(1, [], height), pane(view, right, width - 1 - paneW, height)]);
}

function centeredLine(line: string, width: number): string {
  return " ".repeat(Math.max(0, Math.floor((width - visibleWidth(line)) / 2))) + line;
}

/** One side of the compare: the name line, the picture and, when captions are in use, the caption line. */
function pane(view: LayoutView, i: number | undefined, width: number, height: number): Block {
  if (i === undefined) return textBlock(width, centered(view.theme.fg("muted", "(only one image)"), width, height));
  const path = view.paths[i]!;
  const caption = view.captions.size > 0 ? [fit(view.captions.has(path) ? view.theme.fg("muted", truncateToWidth(view.captions.get(path)!, width, "…")) : "", width)] : [];
  const name = [view.theme.fg(i === view.index ? "accent" : "muted", truncateToWidth(basename(path), width, "…"))];
  const room = Math.max(1, height - 1 - caption.length);
  const picture = view.kitty ? pictureBlock(view.pictures, view.theme, i, width, room) : textBlock(width, centered(view.theme.fg("muted", basename(path)), width, room));
  return vjoin([textBlock(width, name), picture, ...(caption.length ? [textBlock(width, caption)] : [])]);
}
