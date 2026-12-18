import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, truncateToWidth, type Component, type Focusable } from "@earendil-works/pi-tui";
import { finalize, type Block } from "./canvas.ts";
import { headerLine, helpLine } from "./chrome.ts";
import { keyAction, type CarouselAction } from "./keys.ts";
import { drawLayout, type LayoutView } from "./layouts.ts";
import { fitGrid, gridPage, gridRows, gridShape, MIN_TILE_HEIGHT, moveInGrid, nextLayout, pageTarget, previousLayout, type GridShape, type Layout } from "./layout.ts";
import { changeMarks, markBadge, markTotals, Marks, type MarkAction } from "./marks.ts";
import { PictureCache } from "./picture.ts";
import type { SaveTarget, ViewSettings } from "./prefs.ts";
import { ActionMenu, QueryField, SavePrompt, type ActionChoice, type Prompt } from "./prompts.ts";
import type { Section } from "./query.ts";
import { NO_IMAGES_MATCH } from "./view.ts";
import { carouselResult, type CarouselOptions, type CarouselResult } from "./types.ts";
import { applyUserQuery, baseQuery, currentView, describeView, rebuildView, saveChoices, saveView, usesMarkTerms, type CarouselRules, type RebuiltView } from "./viewedit.ts";

export type { CarouselOptions, CarouselResult } from "./types.ts";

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
  private readonly marks = new Marks();
  private readonly captions: ReadonlyMap<string, string>;
  private readonly actions: ActionChoice[];
  /** `v` was pressed and the next key names a layout. */
  private layoutPicker = false;
  /** The selected image was kept in a list a mark filter would now drop it from, until the user moves. */
  private keptByMark = false;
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
    this.captions = options.captions ?? new Map();
    this.actions = options.actions ?? [];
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
    const action = keyAction(data, { layout: this.layout, actions: this.actions.length > 0, layoutPicker: this.layoutPicker });
    if (action) this.dispatch(action);
  }

  invalidate(): void {
    this.pictures.clear();
  }

  render(width: number): string[] {
    this.lastWidth = width;
    const body = this.bodyRows();
    const view = this.view();
    const parts: (Block | string[])[] = [[this.header(width)], ...drawLayout(this.layout, view, width, body, this.gridNow(width, body))];
    parts.push(this.bottom(width));
    return parts.flatMap((p) => (Array.isArray(p) ? p : finalize(p)));
  }

  private view(): LayoutView {
    return { paths: this.paths, index: this.index, sections: this.sections, theme: this.theme, kitty: this.kitty, pictures: this.pictures, marks: this.marks, captions: this.captions };
  }

  private header(width: number): string {
    const section = this.sections.find((x) => this.index >= x.start && this.index < x.start + x.count);
    const path = this.paths[this.index]!;
    return headerLine(this.theme, { path, index: this.index, count: this.paths.length, layout: this.layout, page: this.layout === "grid" ? this.pageNow() : undefined, section: section?.title, ignored: this.ignored, badge: markBadge(this.marks, path), totals: markTotals(this.marks.counts()) }, width);
  }

  /** The lines under the images: a prompt if one is open, else a notice or the help line. */
  private bottom(width: number): string[] {
    if (this.prompt) return this.prompt.lines(width);
    return [this.notice ? this.theme.fg("warning", truncateToWidth(this.notice, width, "…")) : this.theme.fg("dim", truncateToWidth(this.help(), width, "…"))];
  }

  private help(): string {
    return helpLine({ layout: this.layout, actions: this.actions.length > 0, rules: !!this.rules, layoutPicker: this.layoutPicker });
  }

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
      case "previousLayout":
        this.setLayout(previousLayout(this.layout));
        break;
      case "layoutPicker":
      case "cancelLayoutPicker":
        this.layoutPicker = action.type === "layoutPicker";
        this.requestRender();
        break;
      case "pick":
      case "reject":
      case "stars":
      case "select":
        this.mark(action);
        break;
      case "actionMenu":
        this.openActions();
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
    const target = ((i % n) + n) % n;
    if (this.keptByMark) {
      const rebuilt = this.rules && rebuildView(this.rules, this.userView, this.paths[target], this.marks);
      this.keptByMark = false;
      if (rebuilt) return this.adopt(rebuilt);
    }
    this.index = target;
    this.requestRender();
  }

  private setLayout(layout: Layout): void {
    this.layoutPicker = false;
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

  /** Changes the selected image's marks; under a mark filter the image stays shown until the user moves. */
  private mark(action: MarkAction): void {
    changeMarks(this.marks, action, this.paths[this.index]!);
    const rules = this.rules;
    const rebuilt = rules && usesMarkTerms(rules, this.userView) ? rebuildView(rules, this.userView, this.paths[this.index], this.marks, true) : undefined;
    if (!rebuilt) return this.requestRender();
    this.keptByMark = true;
    this.adopt(rebuilt);
  }

  private openActions(): void {
    const path = this.paths[this.index]!;
    this.prompt = new ActionMenu(this.theme, basename(path), this.actions, (action) => this.done({ ...this.result(), action }), () => this.closePrompt());
    this.requestRender();
  }

  /** Shows a rebuilt list; the picture cache is rebuilt for its paths. */
  private adopt(next: RebuiltView): void {
    this.userView = next.user;
    this.paths = next.shown.paths;
    this.sections = next.shown.sections;
    this.index = next.shown.index;
    this.ignored = next.applied.ignored;
    this.pictures = new PictureCache(this.paths, this.theme);
    this.requestRender();
  }

  private openQuery(): void {
    const rules = this.rules;
    if (!rules) return;
    const field: QueryField = new QueryField(this.theme, this.userView.query ?? "", baseQuery(rules), (text) => this.applyQuery(text, field), () => this.closePrompt());
    this.prompt = field;
    this.requestRender();
  }

  /** Rebuilds the shown list with the user's `text`, keeping the selected image; a query that keeps nothing changes nothing. */
  private applyQuery(text: string, field: QueryField): void {
    const next = applyUserQuery(this.rules!, this.userView, text, this.paths[this.index], this.marks);
    if (!next) {
      field.notice = NO_IMAGES_MATCH;
      return;
    }
    this.keptByMark = false;
    this.adopt(next);
    this.closePrompt();
  }

  private openSave(): void {
    const rules = this.rules;
    if (!rules) return;
    const summary = describeView(currentView(rules, this.userView, this.layout, this.gridRequest));
    this.prompt = new SavePrompt(this.theme, summary, saveChoices(rules), (target) => this.save(target), () => this.closePrompt());
    this.requestRender();
  }

  private save(target: SaveTarget): void {
    this.notice = saveView(this.rules!, target, currentView(this.rules!, this.userView, this.layout, this.gridRequest));
    this.closePrompt();
  }

  private closePrompt(): void {
    this.prompt = undefined;
    this.requestRender();
  }

  private result(): CarouselResult {
    return carouselResult({ index: this.index, layout: this.layout, userView: this.userView, paths: this.paths, openedPaths: this.openedPaths, marks: this.marks });
  }

  /** Rows for the images: the screen less the header, the lines under the images and Pi's own footer. */
  private bodyRows(): number {
    return Math.max(MIN_TILE_HEIGHT * 2, this.screenRows() - 5 - this.bottom(this.lastWidth).length);
  }
}
