import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getImageDimensions, Image, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { textBlock, type Block } from "./canvas.ts";
import { mimeOf } from "./images.ts";
import type { PixelSize } from "./rects.ts";

/** Decoded files and sized pictures kept in memory; older ones are read again when needed. */
const MAX_FILES = 24;
const MAX_PICTURES = 96;

class Lru<K, V> {
  private map = new Map<K, V>();
  private readonly max: number;
  constructor(max: number) {
    this.max = max;
  }
  get(key: K): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }
  set(key: K, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as K);
  }
  clear(): void {
    this.map.clear();
  }
}

/** Reads the image files and keeps them, and the pictures fitted to an area, in memory. */
export class PictureCache {
  private readonly files = new Lru<number, { data: string; mime: string } | string>(MAX_FILES);
  private readonly pictures = new Lru<string, Image | string>(MAX_PICTURES);
  private readonly sizes = new Map<number, PixelSize | undefined>();
  private readonly paths: string[];
  private readonly theme: Theme;

  constructor(paths: string[], theme: Theme) {
    this.paths = paths;
    this.theme = theme;
  }

  /** Forgets the sized pictures (the terminal or its cell size changed); files stay cached. */
  clear(): void {
    this.pictures.clear();
  }

  /** Image `i` fitted to width × height cells, or why it can't be shown. */
  sized(i: number, width: number, height: number): Image | string {
    const key = `${i}:${width}x${height}`;
    const cached = this.pictures.get(key);
    if (cached) return cached;
    const file = this.file(i);
    const made =
      typeof file === "string"
        ? file
        : new Image(file.data, file.mime, { fallbackColor: (s) => this.theme.fg("muted", s) }, { maxWidthCells: width, maxHeightCells: height, filename: basename(this.paths[i]!) });
    this.pictures.set(key, made);
    return made;
  }

  /** Image `i`'s pixel size read from its header, or undefined when the file can't be read. */
  pixels(i: number): PixelSize | undefined {
    if (this.sizes.has(i)) return this.sizes.get(i);
    const file = this.file(i);
    const size = typeof file === "string" ? undefined : (getImageDimensions(file.data, file.mime) ?? undefined);
    this.sizes.set(i, size);
    return size;
  }

  /** Image `i`'s base64 data and mime type, or why it can't be read. */
  file(i: number): { data: string; mime: string } | string {
    const cached = this.files.get(i);
    if (cached) return cached;
    const path = this.paths[i]!;
    let made: { data: string; mime: string } | string;
    try {
      made = { data: readFileSync(path).toString("base64"), mime: mimeOf(path)! };
    } catch (error) {
      made = `Can't read ${basename(path)}: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.files.set(i, made);
    return made;
  }
}

/** A borderless area with image `i` centered in it as a Kitty placement (Kitty only). */
export function pictureBlock(cache: PictureCache, theme: Theme, i: number, width: number, height: number): Block {
  const area = textBlock(width, [], height);
  const pic = cache.sized(i, width, height);
  const first = typeof pic === "string" ? pic : (pic.render(width + 2)[0] ?? "");
  if (typeof pic === "string" || !first.startsWith("\x1b_G")) {
    return textBlock(width, centered(theme.fg("muted", typeof pic === "string" ? pic : first), width, height));
  }
  const rows = pic.render(width + 2).length;
  const controls = /^\x1b_G([^;]*);/.exec(first)?.[1] ?? "";
  const cols = Number(/(?:^|,)c=(\d+)/.exec(controls)?.[1] ?? width);
  area.placements.push({ row: Math.max(0, Math.floor((height - rows) / 2)), col: Math.max(0, Math.floor((width - cols) / 2)), rows, sequence: first });
  return area;
}

/** `text` on the middle row of a width × height area, centered; the other rows are empty. */
export function centered(text: string, width: number, height: number): string[] {
  const line = truncateToWidth(text, width, "…");
  const pad = " ".repeat(Math.max(0, Math.floor((width - visibleWidth(line)) / 2)));
  return Array.from({ length: height }, (_, r) => (r === Math.floor((height - 1) / 2) ? pad + line : ""));
}
