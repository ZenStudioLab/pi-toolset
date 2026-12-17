import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import {
  getCapabilities,
  Image,
  Key,
  matchesKey,
  truncateToWidth,
  visibleWidth,
  type Component,
  type Focusable,
} from "@earendil-works/pi-tui";
import { finalize, fit, hjoin, textBlock, vjoin, type Block } from "./canvas.ts";
import { mimeOf } from "./images.ts";
import {
  fitGrid,
  gridShape,
  LAYOUTS,
  MIN_TILE_HEIGHT,
  MIN_TILE_WIDTH,
  moveInGrid,
  nextLayout,
  pageStart,
  windowStart,
  type Direction,
  type GridShape,
  type Layout,
} from "./layout.ts";

const MAX_DOTS = 60;
/** Decoded files and sized pictures kept in memory; older ones are read again when needed. */
const MAX_FILES = 24;
const MAX_PICTURES = 96;

export interface CarouselOptions {
  layout?: Layout;
  /** Grid size; a missing value is chosen from the image count. */
  grid?: Partial<GridShape>;
}

export interface CarouselResult {
  /** Index of the image selected when the user closed the carousel. */
  index: number;
  layout: Layout;
}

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

/**
 * Images shown like a video call's layouts:
 * - spotlight: one large image and a dot bar;
 * - filmstrip: a large image above a row of thumbnails;
 * - sidebar: a large image beside a column of thumbnails;
 * - grid: equal tiles, `columns × rows` per page.
 * Several images on screen at once need the Kitty graphics protocol; on other terminals the
 * thumbnails and tiles show file names and only the large image is drawn.
 */
export class Carousel implements Component, Focusable {
  focused = false;
  private index = 0;
  private layout: Layout;
  private gridRequest: Partial<GridShape>;
  private files = new Lru<number, { data: string; mime: string } | string>(MAX_FILES);
  private pictures = new Lru<string, Image | string>(MAX_PICTURES);
  private readonly kitty = getCapabilities().images === "kitty";
  /** Width of the last render, so arrow keys move through the grid that is on screen. */
  private lastWidth = 120;

  private readonly paths: string[];
  private readonly theme: Theme;
  private readonly screenRows: () => number;
  private readonly requestRender: () => void;
  private readonly done: (result: CarouselResult) => void;

  constructor(
    paths: string[],
    theme: Theme,
    screenRows: () => number,
    requestRender: () => void,
    done: (result: CarouselResult) => void,
    options: CarouselOptions = {},
  ) {
    this.paths = paths;
    this.theme = theme;
    this.screenRows = screenRows;
    this.requestRender = requestRender;
    this.done = done;
    this.layout = options.layout ?? "spotlight";
    this.gridRequest = { ...options.grid };
  }

  handleInput(data: string): void {
    const n = this.paths.length;
    const grid = this.layout === "grid";
    const arrow = (d: Direction) => this.select(grid ? moveInGrid(this.index, n, this.gridNow().columns, d) : this.index + (d === "left" || d === "up" ? -1 : 1));
    if (matchesKey(data, Key.left) || data === "h") arrow("left");
    else if (matchesKey(data, Key.right) || data === "l") arrow("right");
    else if ((matchesKey(data, Key.up) || data === "k") && (grid || this.layout === "sidebar")) arrow("up");
    else if ((matchesKey(data, Key.down) || data === "j") && (grid || this.layout === "sidebar")) arrow("down");
    else if (matchesKey(data, Key.home)) this.select(0);
    else if (matchesKey(data, Key.end)) this.select(n - 1);
    else if (grid && matchesKey(data, Key.pageUp)) this.select(Math.max(0, this.index - this.perPage()));
    else if (grid && matchesKey(data, Key.pageDown)) this.select(Math.min(n - 1, this.index + this.perPage()));
    else if (grid && matchesKey(data, Key.enter)) this.setLayout("spotlight");
    else if (data >= "1" && data <= String(LAYOUTS.length)) this.setLayout(LAYOUTS[Number(data) - 1]!);
    else if (matchesKey(data, Key.tab)) this.setLayout(nextLayout(this.layout));
    else if (grid && (data === "+" || data === "=")) this.resizeGrid(1);
    else if (grid && data === "-") this.resizeGrid(-1);
    else if (matchesKey(data, Key.escape) || matchesKey(data, Key.enter) || data === "q") this.done({ index: this.index, layout: this.layout });
  }

  invalidate(): void {
    this.pictures.clear();
  }

  render(width: number): string[] {
    this.lastWidth = width;
    const body = this.bodyRows();
    const parts: (Block | string[])[] = [[this.header(width)]];
    switch (this.layout) {
      case "spotlight":
        parts.push(this.main(width, body - (this.paths.length > 1 ? 1 : 0)));
        if (this.paths.length > 1) parts.push([truncateToWidth(this.dots(), width)]);
        break;
      case "filmstrip":
        parts.push(...this.filmstrip(width, body));
        break;
      case "sidebar":
        parts.push(...(this.kitty ? [this.sidebar(width, body)] : this.filmstrip(width, body)));
        break;
      case "grid":
        parts.push(this.grid(width, body));
        break;
    }
    parts.push([this.theme.fg("dim", truncateToWidth(this.help(), width, "…"))]);
    return parts.flatMap((p) => (Array.isArray(p) ? p : finalize(p)));
  }

  // --- layouts -----------------------------------------------------------------------------

  private filmstrip(width: number, height: number): (Block | string[])[] {
    const thumbH = clamp(Math.floor(height / 4), MIN_TILE_HEIGHT, 9);
    const count = Math.max(1, Math.min(this.paths.length, Math.floor(width / Math.max(MIN_TILE_WIDTH, (thumbH - 2) * 3 + 2))));
    const tileW = Math.floor(width / count);
    const start = windowStart(this.index, this.paths.length, count);
    const strip = hjoin(range(start, start + count).map((i) => this.tile(i, tileW, thumbH)));
    return [this.main(width, height - thumbH), strip];
  }

  private sidebar(width: number, height: number): Block {
    const sideW = clamp(Math.round(width * 0.22), 16, 36);
    const thumbH = clamp(Math.round((sideW - 2) / 3) + 2, MIN_TILE_HEIGHT, 10);
    const count = Math.max(1, Math.min(this.paths.length, Math.floor(height / thumbH)));
    const start = windowStart(this.index, this.paths.length, count);
    const column = vjoin(range(start, start + count).map((i) => this.tile(i, sideW, thumbH)));
    return hjoin([this.picture(this.index, width - sideW - 1, height), textBlock(1, [], height), column]);
  }

  private grid(width: number, height: number): Block {
    const { columns, rows } = this.gridNow(width, height);
    const per = columns * rows;
    const start = pageStart(this.index, per);
    const tileW = Math.floor(width / columns);
    const tileH = Math.floor(height / rows);
    const lines: Block[] = [];
    for (let r = 0; r < rows; r++) {
      const row: Block[] = [];
      for (let c = 0; c < columns; c++) {
        const i = start + r * columns + c;
        row.push(i < this.paths.length ? this.tile(i, tileW, tileH) : textBlock(tileW, [], tileH));
      }
      lines.push(hjoin(row));
    }
    return vjoin(lines);
  }

  /** The selected image, as large as the area allows. */
  private main(width: number, height: number): Block | string[] {
    if (this.kitty) return this.picture(this.index, width, height);
    const pic = this.sized(this.index, width, height);
    return typeof pic === "string" ? [this.theme.fg("warning", truncateToWidth(pic, width))] : [...pic.render(width)];
  }

  // --- pieces ------------------------------------------------------------------------------

  /** A bordered tile: the picture (or, without Kitty, the name) inside, the name on the bottom edge. */
  private tile(i: number, width: number, height: number): Block {
    const t = this.theme;
    const on = i === this.index;
    const edge = (s: string) => t.fg(on ? "borderAccent" : "borderMuted", s);
    const innerW = Math.max(1, width - 2);
    const innerH = Math.max(1, height - 2);
    const inner = this.kitty ? this.picture(i, innerW, innerH) : textBlock(innerW, centered(t.fg("muted", basename(this.paths[i]!)), innerW, innerH));
    const label = truncateToWidth(` ${i + 1} ${basename(this.paths[i]!)} `, Math.max(0, innerW - 1), "…");
    const bottom = edge("└─") + t.fg(on ? "accent" : "muted", label) + edge("─".repeat(Math.max(0, innerW - 1 - visibleWidth(label))) + "┘");
    const lines = [edge(`┌${"─".repeat(innerW)}┐`), ...inner.lines.map((l) => edge("│") + l + edge("│")), bottom];
    return { width, lines: lines.map((l) => fit(l, width)), placements: inner.placements.map((p) => ({ ...p, row: p.row + 1, col: p.col + 1 })) };
  }

  /** A borderless area with image `i` centered in it (Kitty only). */
  private picture(i: number, width: number, height: number): Block {
    const area = textBlock(width, [], height);
    const pic = this.sized(i, width, height);
    const first = typeof pic === "string" ? pic : (pic.render(width + 2)[0] ?? "");
    if (typeof pic === "string" || !first.startsWith("\x1b_G")) {
      return textBlock(width, centered(this.theme.fg("muted", typeof pic === "string" ? pic : first), width, height));
    }
    const rows = pic.render(width + 2).length;
    const controls = /^\x1b_G([^;]*);/.exec(first)?.[1] ?? "";
    const cols = Number(/(?:^|,)c=(\d+)/.exec(controls)?.[1] ?? width);
    area.placements.push({ row: Math.max(0, Math.floor((height - rows) / 2)), col: Math.max(0, Math.floor((width - cols) / 2)), rows, sequence: first });
    return area;
  }

  /** Image `i` fitted to width × height cells, or why it can't be shown. */
  private sized(i: number, width: number, height: number): Image | string {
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

  private file(i: number): { data: string; mime: string } | string {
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

  private header(width: number): string {
    const t = this.theme;
    const n = this.paths.length;
    let where = `${this.index + 1} / ${n}`;
    if (this.layout === "grid") {
      const per = this.perPage();
      where += `  page ${Math.floor(this.index / per) + 1} / ${Math.ceil(n / per)}`;
    }
    return truncateToWidth(`${t.fg("accent", basename(this.paths[this.index]!))}  ${t.fg("muted", where)}  ${t.fg("dim", this.layout)}`, width);
  }

  private help(): string {
    const move = this.layout === "grid" ? "arrows move · pgup/pgdn page · enter spotlight · +/- tiles" : this.layout === "sidebar" ? "←/→ or ↑/↓ previous/next" : "←/→ previous/next";
    return `${move} · 1 spotlight 2 filmstrip 3 sidebar 4 grid · tab next layout · esc close`;
  }

  private dots(): string {
    const n = this.paths.length;
    const start = n <= MAX_DOTS ? 0 : windowStart(this.index, n, MAX_DOTS);
    let out = "";
    for (let i = start; i < Math.min(n, start + MAX_DOTS); i++) out += i === this.index ? this.theme.fg("accent", "●") : this.theme.fg("dim", "○");
    return out;
  }

  // --- state -------------------------------------------------------------------------------

  private select(i: number): void {
    const n = this.paths.length;
    this.index = ((i % n) + n) % n;
    this.requestRender();
  }

  private setLayout(layout: Layout): void {
    this.layout = layout;
    this.requestRender();
  }

  private resizeGrid(step: number): void {
    const now = this.gridNow();
    this.gridRequest = { columns: Math.max(1, now.columns + step), rows: Math.max(1, now.rows + step) };
    this.requestRender();
  }

  /** The grid in use: the requested or automatic size, shrunk to fit the screen. */
  private gridNow(width = this.lastWidth, height = this.bodyRows()): GridShape {
    return fitGrid(gridShape(this.paths.length, this.gridRequest), width, height);
  }

  private perPage(): number {
    const g = this.gridNow();
    return g.columns * g.rows;
  }

  /** Rows for the images: the screen less the header, help line and Pi's own footer. */
  private bodyRows(): number {
    return Math.max(MIN_TILE_HEIGHT * 2, this.screenRows() - 6);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
}

function centered(text: string, width: number, height: number): string[] {
  const line = truncateToWidth(text, width, "…");
  const pad = " ".repeat(Math.max(0, Math.floor((width - visibleWidth(line)) / 2)));
  return Array.from({ length: height }, (_, r) => (r === Math.floor((height - 1) / 2) ? pad + line : ""));
}
