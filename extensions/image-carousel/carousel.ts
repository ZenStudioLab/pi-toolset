import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Image, Key, matchesKey, truncateToWidth, type Component, type Focusable } from "@earendil-works/pi-tui";
import { mimeOf } from "./images.ts";

const MAX_IMAGE_ROWS = 24;
const MAX_DOTS = 60;

export interface CarouselResult {
  /** Index of the image the user was looking at when they closed it. */
  index: number;
}

/**
 * A full-width carousel: filename and position, the current image, a dot bar, and key help.
 * Left/Right (also h/l) move one image, Home/End jump, Escape/q/Enter closes.
 */
export class Carousel implements Component, Focusable {
  focused = false;
  private index = 0;
  private cache = new Map<number, Image | string>();

  constructor(
    private readonly paths: string[],
    private readonly theme: Theme,
    private readonly requestRender: () => void,
    private readonly done: (result: CarouselResult) => void,
  ) {}

  handleInput(data: string): void {
    const n = this.paths.length;
    if (matchesKey(data, Key.left) || data === "h") this.go(this.index - 1);
    else if (matchesKey(data, Key.right) || data === "l") this.go(this.index + 1);
    else if (matchesKey(data, Key.home)) this.go(0);
    else if (matchesKey(data, Key.end)) this.go(n - 1);
    else if (matchesKey(data, Key.escape) || matchesKey(data, Key.enter) || data === "q") this.done({ index: this.index });
  }

  invalidate(): void {
    this.cache.clear();
  }

  render(width: number): string[] {
    const t = this.theme;
    const n = this.paths.length;
    const path = this.paths[this.index]!;
    const lines: string[] = [];
    lines.push(truncateToWidth(`${t.fg("accent", basename(path))}  ${t.fg("muted", `${this.index + 1} / ${n}`)}`, width));
    const shown = this.imageAt(this.index, width);
    if (typeof shown === "string") lines.push(t.fg("warning", truncateToWidth(shown, width)));
    else lines.push(...shown.render(width));
    if (n > 1) lines.push(truncateToWidth(this.dots(), width));
    lines.push(t.fg("dim", truncateToWidth("←/→ previous/next · home/end · esc close", width)));
    return lines;
  }

  private go(i: number): void {
    const n = this.paths.length;
    this.index = ((i % n) + n) % n;
    this.requestRender();
  }

  private dots(): string {
    const n = this.paths.length;
    // Past MAX_DOTS, show a window of dots around the current image.
    const start = n <= MAX_DOTS ? 0 : Math.min(Math.max(0, this.index - MAX_DOTS / 2), n - MAX_DOTS);
    const end = Math.min(n, start + MAX_DOTS);
    let out = "";
    for (let i = start; i < end; i++) out += i === this.index ? this.theme.fg("accent", "●") : this.theme.fg("dim", "○");
    return out;
  }

  private imageAt(i: number, width: number): Image | string {
    const cached = this.cache.get(i);
    if (cached) return cached;
    const path = this.paths[i]!;
    let made: Image | string;
    try {
      made = new Image(
        readFileSync(path).toString("base64"),
        mimeOf(path)!,
        { fallbackColor: (s) => this.theme.fg("muted", s) },
        { maxWidthCells: Math.max(10, width - 2), maxHeightCells: MAX_IMAGE_ROWS, filename: basename(path) },
      );
    } catch (error) {
      made = `Can't read ${basename(path)}: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.cache.set(i, made);
    return made;
  }
}
