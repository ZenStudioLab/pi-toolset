import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, truncateToWidth, type Component, type Focusable } from "@earendil-works/pi-tui";
import { finalize, type Block } from "./canvas.ts";
import { keyAction, type CarouselAction } from "./keys.ts";
import { dotBar, filmstrip, grid, sidebar, spotlight, type LayoutView } from "./layouts.ts";
import { fitGrid, gridPage, gridRows, gridShape, MIN_TILE_HEIGHT, moveInGrid, nextLayout, pageTarget, type GridShape, type Layout } from "./layout.ts";
import { PictureCache } from "./picture.ts";
import type { SaveTarget, ViewSettings } from "./prefs.ts";
import { QueryField, SavePrompt, type Prompt } from "./prompts.ts";
import type { Section } from "./query.ts";
import { NO_IMAGES_MATCH } from "./view.ts";
import { applyUserQuery, baseQuery, currentView, describeView, saveChoices, saveView, type CarouselRules } from "./viewedit.ts";

export interface CarouselOptions {
  layout?: Layout;
  /** Grid size; a missing value is chosen from the image count. */
  grid?: Partial<GridShape>;
  /** Sections of the shown list; the grid starts each on a new row under a heading. */
  sections?: Section[];
  /** What `/` and `S` need; without it those keys do nothing. */
  rules?: CarouselRules;
  /** Query terms that were not understood, noted in the header. */
  ignored?: string[];
}

export interface CarouselResult {
  /** Index of the image selected when the user closed the carousel. */
  index: number;
  layout: Layout;
  /** What the user changed with keys while looking (their query, layout, grid size), for the applied view. */
  view?: ViewSettings;
  /** The shown list at close, present only when the user's query changed it; `index` points into it. */
  paths?: string[];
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
  private pictures: PictureCache;
  private readonly kitty = getCapabilities().images === "kitty";
  /** Width of the last render, so arrow keys move through the grid that is on screen. */
  private lastWidth = 120;

  private paths: string[];
  private readonly openedPaths: string[];
  private sections: Section[];
  private ignored: string[];
  private readonly rules?: CarouselRules;
  /** What the user changed with keys: reported in the result. */
  private userView: ViewSettings = {};
  private prompt?: Prompt;
  private notice?: string;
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
    this.openedPaths = paths;
    this.sections = options.sections ?? [];
    this.ignored = options.ignored ?? [];
    this.rules = options.rules;
    this.theme = theme;
    this.screenRows = screenRows;
    this.requestRender = requestRender;
    this.done = done;
    this.layout = options.layout ?? "spotlight";
    this.gridRequest = { ...options.grid };
    this.pictures = new PictureCache(paths, theme);
  }

  handleInput(data: string): void {
    if (this.prompt) {
      this.prompt.handleInput(data);
      this.requestRender();
      return;
    }
    this.notice = undefined;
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
        if (this.paths.length > 1) parts.push([truncateToWidth(dotBar(view), width)]);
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
    parts.push(this.bottom(width));
    return parts.flatMap((p) => (Array.isArray(p) ? p : finalize(p)));
  }

  // --- pieces ------------------------------------------------------------------------------

  private view(): LayoutView {
    return { paths: this.paths, index: this.index, sections: this.sections, theme: this.theme, kitty: this.kitty, pictures: this.pictures };
  }

  private header(width: number): string {
    const t = this.theme;
    const n = this.paths.length;
    let where = `${this.index + 1} / ${n}`;
    if (this.layout === "grid") {
      const { page, pages } = this.pageNow();
      where += `  page ${page + 1} / ${pages}`;
    }
    const section = this.sections.find((s) => this.index >= s.start && this.index < s.start + s.count);
    const extra = (section ? `  ${t.fg("muted", section.title)}` : "") + (this.ignored.length ? `  ${t.fg("warning", `ignored: ${this.ignored.join(" ")}`)}` : "");
    return truncateToWidth(`${t.fg("accent", basename(this.paths[this.index]!))}  ${t.fg("muted", where)}${extra}  ${t.fg("dim", this.layout)}`, width);
  }

  /** The lines under the images: a prompt if one is open, else a notice or the help line. */
  private bottom(width: number): string[] {
    if (this.prompt) return this.prompt.lines(width);
    return [this.notice ? this.theme.fg("warning", truncateToWidth(this.notice, width, "…")) : this.theme.fg("dim", truncateToWidth(this.help(), width, "…"))];
  }

  private help(): string {
    const move = this.layout === "grid" ? "arrows move · pgup/pgdn page · enter spotlight · +/- tiles" : this.layout === "sidebar" ? "←/→ or ↑/↓ previous/next" : "←/→ previous/next";
    return `${move}${this.rules ? " · / filter · S save view" : ""} · 1 spotlight 2 filmstrip 3 sidebar 4 grid · tab next layout · esc close`;
  }

  // --- state -------------------------------------------------------------------------------

  private dispatch(action: CarouselAction): void {
    const n = this.paths.length;
    switch (action.type) {
      case "move": {
        const d = action.direction;
        this.select(this.layout === "grid" ? moveInGrid(this.index, n, this.gridNow().columns, d, this.sectionStarts()) : this.index + (d === "left" || d === "up" ? -1 : 1));
        break;
      }
      case "first":
        this.select(0);
        break;
      case "last":
        this.select(n - 1);
        break;
      case "page":
        this.select(pageTarget(this.paths.length, this.gridNow(), this.index, action.step, this.sectionStarts()));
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
      case "query":
        this.openQuery();
        break;
      case "save":
        this.openSave();
        break;
      case "close":
        this.done(this.result());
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
    this.userView.layout = layout;
    this.requestRender();
  }

  private resizeGrid(step: number): void {
    const now = this.gridNow();
    this.gridRequest = { columns: Math.max(1, now.columns + step), rows: Math.max(1, now.rows + step) };
    this.userView = { ...this.userView, ...this.gridRequest };
    this.requestRender();
  }

  /** The grid in use: the requested or automatic size, shrunk to fit the screen. */
  private gridNow(width = this.lastWidth, height = this.bodyRows()): GridShape {
    return fitGrid(gridShape(this.paths.length, this.gridRequest), width, height);
  }

  private pageNow(): { page: number; pages: number } {
    const g = this.gridNow();
    return gridPage(gridRows(this.paths.length, g.columns, this.sectionStarts()), this.index, g.rows);
  }

  private sectionStarts(): number[] {
    return this.sections.map((s) => s.start);
  }

  // --- query, save and result --------------------------------------------------------------

  private openQuery(): void {
    const rules = this.rules;
    if (!rules) return;
    const field: QueryField = new QueryField(this.theme, this.userView.query ?? "", baseQuery(rules), (text) => this.applyQuery(text, field), () => this.closePrompt());
    this.prompt = field;
    this.requestRender();
  }

  /** Rebuilds the shown list with the user's `text`, keeping the selected image; a query that keeps nothing changes nothing. */
  private applyQuery(text: string, field: QueryField): void {
    const next = applyUserQuery(this.rules!, this.userView, text, this.paths[this.index]);
    if (!next) {
      field.notice = NO_IMAGES_MATCH;
      return;
    }
    this.userView = next.user;
    this.paths = next.shown.paths;
    this.sections = next.shown.sections;
    this.index = next.shown.index;
    this.ignored = next.applied.ignored;
    this.pictures = new PictureCache(this.paths, this.theme);
    this.closePrompt();
  }

  private openSave(): void {
    const rules = this.rules;
    if (!rules) return;
    const summary = describeView(this.currentView());
    this.prompt = new SavePrompt(this.theme, summary, saveChoices(rules), (target) => this.save(target), () => this.closePrompt());
    this.requestRender();
  }

  private save(target: SaveTarget): void {
    this.notice = saveView(this.rules!, target, this.currentView());
    this.closePrompt();
  }

  private currentView(): ViewSettings {
    return currentView(this.rules!, this.userView, this.layout, this.gridRequest);
  }

  private closePrompt(): void {
    this.prompt = undefined;
    this.requestRender();
  }

  private result(): CarouselResult {
    const listChanged = this.paths.length !== this.openedPaths.length || this.paths.some((p, i) => p !== this.openedPaths[i]);
    return {
      index: this.index,
      layout: this.layout,
      ...(Object.keys(this.userView).length ? { view: { ...this.userView } } : {}),
      ...(listChanged ? { paths: this.paths } : {}),
    };
  }

  /** Rows for the images: the screen less the header, the lines under the images and Pi's own footer. */
  private bodyRows(): number {
    return Math.max(MIN_TILE_HEIGHT * 2, this.screenRows() - 5 - this.bottom(this.lastWidth).length);
  }
}
