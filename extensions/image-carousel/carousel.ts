import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, truncateToWidth, type Component, type Focusable } from "@earendil-works/pi-tui";
import { finalize, type Block } from "./canvas.ts";
import { keyAction, type CarouselAction } from "./keys.ts";
import { filmstrip, grid, sidebar, spotlight, type LayoutView } from "./layouts.ts";
import { fitGrid, gridPage, gridRows, gridShape, MIN_TILE_HEIGHT, moveInGrid, nextLayout, rowOf, windowStart, type GridShape, type Layout } from "./layout.ts";
import { PictureCache } from "./picture.ts";
import type { ViewSettings } from "./prefs.ts";

const MAX_DOTS = 60;

export interface CarouselOptions {
  layout?: Layout;
  /** Grid size; a missing value is chosen from the image count. */
  grid?: Partial<GridShape>;
  /** First image index of each section of the shown list; the grid starts each on a new row. */
  sectionStarts?: number[];
}

export interface CarouselResult {
  /** Index of the image selected when the user closed the carousel. */
  index: number;
  layout: Layout;
  /** What the user changed with keys while looking (their query, layout, grid size), for the applied view. */
  view?: ViewSettings;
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
  private readonly pictures: PictureCache;
  private readonly kitty = getCapabilities().images === "kitty";
  /** Width of the last render, so arrow keys move through the grid that is on screen. */
  private lastWidth = 120;

  private readonly paths: string[];
  private readonly sectionStarts: number[];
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
    this.sectionStarts = options.sectionStarts ?? [];
    this.theme = theme;
    this.screenRows = screenRows;
    this.requestRender = requestRender;
    this.done = done;
    this.layout = options.layout ?? "spotlight";
    this.gridRequest = { ...options.grid };
    this.pictures = new PictureCache(paths, theme);
  }

  handleInput(data: string): void {
    const action = keyAction(data, this.layout);
    if (action) this.dispatch(action);
  }

  invalidate(): void {
    this.pictures.clear();
  }

  render(width: number): string[] {
    this.lastWidth = width;
    const body = this.bodyRows();
    const view = this.view();
    const parts: (Block | string[])[] = [[this.header(width)]];
    switch (this.layout) {
      case "spotlight":
        parts.push(spotlight(view, width, body - (this.paths.length > 1 ? 1 : 0)));
        if (this.paths.length > 1) parts.push([truncateToWidth(this.dots(), width)]);
        break;
      case "filmstrip":
        parts.push(...filmstrip(view, width, body));
        break;
      case "sidebar":
        parts.push(...(this.kitty ? [sidebar(view, width, body)] : filmstrip(view, width, body)));
        break;
      case "grid":
        parts.push(grid(view, width, body, this.gridNow(width, body)));
        break;
    }
    parts.push([this.theme.fg("dim", truncateToWidth(this.help(), width, "…"))]);
    return parts.flatMap((p) => (Array.isArray(p) ? p : finalize(p)));
  }

  // --- pieces ------------------------------------------------------------------------------

  private view(): LayoutView {
    return { paths: this.paths, index: this.index, sectionStarts: this.sectionStarts, theme: this.theme, kitty: this.kitty, pictures: this.pictures };
  }

  private header(width: number): string {
    const t = this.theme;
    const n = this.paths.length;
    let where = `${this.index + 1} / ${n}`;
    if (this.layout === "grid") {
      const { page, pages } = this.pageNow();
      where += `  page ${page + 1} / ${pages}`;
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

  private dispatch(action: CarouselAction): void {
    const n = this.paths.length;
    switch (action.type) {
      case "move": {
        const d = action.direction;
        this.select(this.layout === "grid" ? moveInGrid(this.index, n, this.gridNow().columns, d, this.sectionStarts) : this.index + (d === "left" || d === "up" ? -1 : 1));
        break;
      }
      case "first":
        this.select(0);
        break;
      case "last":
        this.select(n - 1);
        break;
      case "page":
        this.select(this.pageTarget(action.step));
        break;
      case "layout":
        this.setLayout(action.layout);
        break;
      case "nextLayout":
        this.setLayout(nextLayout(this.layout));
        break;
      case "resizeGrid":
        this.resizeGrid(action.step);
        break;
      case "close":
        this.done({ index: this.index, layout: this.layout });
        break;
    }
  }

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

  private pageNow(): { page: number; pages: number } {
    const g = this.gridNow();
    return gridPage(gridRows(this.paths.length, g.columns, this.sectionStarts), this.index, g.rows);
  }

  /** The image selected after PgUp (-1) or PgDn (1): one page of tiles away, or the first tile of the neighbouring page when sections vary the rows. */
  private pageTarget(step: number): number {
    const g = this.gridNow();
    if (this.sectionStarts.length < 2) {
      const per = g.columns * g.rows;
      return step < 0 ? Math.max(0, this.index - per) : Math.min(this.paths.length - 1, this.index + per);
    }
    const rows = gridRows(this.paths.length, g.columns, this.sectionStarts);
    const target = Math.max(0, Math.min(Math.ceil(rows.length / g.rows) - 1, Math.floor(rowOf(rows, this.index) / g.rows) + Math.sign(step)));
    return rows[target * g.rows]!.start;
  }

  /** Rows for the images: the screen less the header, help line and Pi's own footer. */
  private bodyRows(): number {
    return Math.max(MIN_TILE_HEIGHT * 2, this.screenRows() - 6);
  }
}
