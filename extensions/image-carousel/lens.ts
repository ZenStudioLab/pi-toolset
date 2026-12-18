import { ImageIds } from "./kitty.ts";
import type { LensView } from "./layouts.ts";
import { nextImage, shownPairs, type ComparedImages } from "./compare.ts";
import { CENTERED, clampPan, clampTenths, nextZoom, panBy, type Pan, type PanDirection } from "./rects.ts";

/** The divider's first place when a swipe starts: the middle. */
const SWIPE_START = 5;

/**
 * How the images are looked at beyond the plain layouts: the large image's zoom and pan, compare's
 * pairs and swipe divider, and the Kitty ids those pictures are drawn with. Methods that stop a
 * picture return the Kitty commands that delete it, for the carousel to write at once.
 */
export class Lens {
  readonly ids = new ImageIds();
  zoom = 1;
  pan: Pan = CENTERED;
  /** The swipe divider in tenths of the width; undefined when compare shows two panes. */
  swipe?: number;
  /** Which of the agent's pairs compare shows. */
  pairAt = 0;
  private readonly pairs: readonly (readonly [string, string])[];

  constructor(pairs: readonly (readonly [string, string])[] = []) {
    this.pairs = pairs;
  }

  zoomed(): boolean {
    return this.zoom > 1;
  }

  swiping(): boolean {
    return this.swipe !== undefined;
  }

  /** 1x, 2x, 4x, 1x...; the commands that delete the zoomed picture when it returns to 1x. */
  cycleZoom(): string {
    const next = nextZoom(this.zoom);
    return next === 1 ? this.endZoom() : this.setZoom(next);
  }

  panBy(direction: PanDirection): void {
    this.pan = panBy(this.pan, this.zoom, direction);
  }

  startSwipe(): void {
    this.swipe = SWIPE_START;
  }

  moveDivider(step: number): void {
    if (this.swipe !== undefined) this.swipe = clampTenths(this.swipe + step);
  }

  endZoom(): string {
    if (!this.zoomed()) return "";
    this.zoom = 1;
    this.pan = CENTERED;
    return this.ids.deleteSequence("zoom");
  }

  endSwipe(): string {
    if (!this.swiping()) return "";
    this.swipe = undefined;
    return this.ids.deleteSequence("left", "right");
  }

  /** Leaves zoom and swipe. */
  end(): string {
    return this.endZoom() + this.endSwipe();
  }

  /** Makes pair `at` (wrapping) the one compare shows; returns its first image, or undefined without shown pairs. */
  pairTo(paths: string[], at: number): number | undefined {
    const pairs = shownPairs(paths, this.pairs);
    if (!pairs.length) return undefined;
    this.pairAt = ((at % pairs.length) + pairs.length) % pairs.length;
    return pairs[this.pairAt]![0];
  }

  /** The images compare shows: the current pair, else the selected image and the next one. */
  compared(paths: string[], index: number): ComparedImages {
    const pairs = shownPairs(paths, this.pairs);
    const pair = pairs[Math.min(this.pairAt, pairs.length - 1)];
    return pair ? { left: pair[0], right: pair[1] } : { left: index, right: nextImage(index, paths.length) };
  }

  /** What the renderers need, for the images `paths` with `index` selected. */
  view(paths: string[], index: number): LensView {
    return { ids: this.ids, zoom: this.zoom, pan: this.pan, compare: { ...this.compared(paths, index), swipe: this.swipe } };
  }

  /** The header's note about the lens, e.g. `zoom 2x`, `swipe 50%` or `pair 2 / 3`; empty when there is none. */
  status(paths: string[], layout: string): string {
    if (this.zoomed()) return `zoom ${this.zoom}x`;
    if (layout !== "compare") return "";
    if (this.swipe !== undefined) return `swipe ${this.swipe * 10}%`;
    const count = shownPairs(paths, this.pairs).length;
    return count ? `pair ${Math.min(this.pairAt, count - 1) + 1} / ${count}` : "";
  }

  private setZoom(zoom: number): string {
    this.zoom = zoom;
    this.pan = clampPan(this.pan, zoom);
    return "";
  }
}
