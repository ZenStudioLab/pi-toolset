import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, truncateToWidth, type Component, type Focusable } from "@earendil-works/pi-tui";
import { finalize, type Block } from "./canvas.ts";
import { headerLine, helpLine } from "./chrome.ts";
import { infoText, readFacts } from "./info.ts";
import { keyAction, type CarouselAction } from "./keys.ts";
import { Lens } from "./lens.ts";
import { runLensAction, type LensHost } from "./lensactions.ts";
import { drawLayout, type LayoutView } from "./layouts.ts";
import { fitGrid, gridPage, gridRows, gridShape, MIN_TILE_HEIGHT, moveInGrid, nextLayout, pageTarget, previousLayout, type GridShape, type Layout } from "./layout.ts";
import { markBadge, markTotals } from "./marks.ts";
import type { SaveTarget } from "./prefs.ts";
import { ActionMenu, QueryField, SavePrompt, type ActionChoice, type Prompt } from "./prompts.ts";
import type { ImageEntry } from "./query.ts";
import { ShownImages } from "./shown.ts";
import { NO_IMAGES_MATCH } from "./view.ts";
import type { CarouselOptions, CarouselResult } from "./types.ts";
import { baseQuery, currentView, describeView, saveChoices, saveView, type CarouselRules } from "./viewedit.ts";

export type { CarouselOptions, CarouselResult } from "./types.ts";

/**
 * Images shown like a video call's layouts:
 * - spotlight: one large image and a dot bar;
 * - filmstrip: a large image above a row of thumbnails;
 * - sidebar: a large image beside a column of thumbnails;
 * - grid: equal tiles, `columns × rows` per page;
 * - compare: two images side by side, or one picture cut at a divider (swipe).
 * `z` magnifies the large image of the first three layouts.
 * Several images on screen at once need the Kitty graphics protocol; on other terminals the
 * thumbnails and tiles show file names and only the large image is drawn.
 */
export class Carousel implements Component, Focusable {
  focused = false;
  private layout: Layout;
  private gridRequest: Partial<GridShape>;
  private readonly shown: ShownImages;
  private readonly kitty = getCapabilities().images === "kitty";
  /** Width of the last render, so arrow keys move through the grid that is on screen. */
  private lastWidth = 120;

  private readonly rules?: CarouselRules;
  private prompt?: Prompt;
  private notice?: string;
  private readonly lens: Lens;
  private readonly lensHost: LensHost;
  private showInfo = false;
  private readonly captions: ReadonlyMap<string, string>;
  private readonly actions: ActionChoice[];
  /** `v` was pressed and the next key names a layout. */
  private layoutPicker = false;
  private readonly theme: Theme;
  private readonly screenRows: () => number;
  private readonly requestRender: () => void;
  private readonly done: (result: CarouselResult) => void;
  private readonly autoClose?: ReturnType<typeof setTimeout>;
  private finished = false;

  constructor(paths: string[], theme: Theme, screenRows: () => number, requestRender: () => void, done: (result: CarouselResult) => void, options: CarouselOptions = {}) {
    this.shown = new ShownImages(paths, theme, options);
    this.rules = options.rules;
    this.captions = options.captions ?? new Map();
    this.actions = options.actions ?? [];
    this.theme = theme;
    this.screenRows = screenRows;
    this.requestRender = requestRender;
    this.done = done;
    this.lens = new Lens(options.pairs);
    const notify = (text: string) => ((this.notice = text), this.requestRender());
    this.lensHost = { lens: this.lens, kitty: this.kitty, write: options.write, notify, paths: () => this.shown.paths, index: () => this.shown.index };
    this.layout = options.layout ?? "spotlight";
    if (this.layout === "compare") this.shown.index = this.lens.pairTo(paths, 0) ?? 0;
    this.gridRequest = { ...options.grid };
    if (options.autoCloseMs !== undefined) this.autoClose = setTimeout(() => this.finish({ ...this.shown.result(this.layout), timedOut: true }), options.autoCloseMs);
  }

  handleInput(data: string): void {
    if (this.prompt) {
      this.prompt.handleInput(data);
      this.requestRender();
      return;
    }
    this.notice = undefined;
    const action = keyAction(data, { layout: this.layout, actions: this.actions.length > 0, layoutPicker: this.layoutPicker, zoomed: this.lens.zoomed(), swiping: this.lens.swiping() });
    if (action) this.dispatch(action);
  }

  invalidate(): void {
    this.shown.pictures.clear();
  }

  /** Live folder: shows the folder's new listing, keeping the selected image; a zoom of an image that left ends. */
  relist(entries: ImageEntry[]): void {
    const before = this.shown.path();
    if (!this.shown.relist(entries)) return;
    if (this.shown.path() !== before) this.lensHost.write?.(this.lens.endZoom());
    this.requestRender();
  }

  render(width: number): string[] {
    this.lastWidth = width;
    const body = this.bodyRows();
    const view = this.view();
    const parts: (Block | string[])[] = [[this.header(width), ...this.underHeader(width)], ...drawLayout(this.layout, view, width, body, this.gridNow(width, body))];
    return parts.flatMap((p) => (Array.isArray(p) ? p : finalize(p)));
  }

  private view(): LayoutView {
    const { paths, index, sections, pictures, marks } = this.shown;
    return { paths, index, sections, theme: this.theme, kitty: this.kitty, pictures, marks, captions: this.captions, lens: this.lens.view(paths, index) };
  }

  private header(width: number): string {
    const { paths, index, marks, ignored } = this.shown;
    const section = this.shown.sections.find((x) => index >= x.start && index < x.start + x.count);
    const path = this.shown.path();
    const page = this.layout === "grid" ? this.pageNow() : undefined;
    return headerLine(this.theme, { path, index, count: paths.length, layout: this.layout, page, section: section?.title, status: this.lens.status(paths, this.layout), ignored, badge: markBadge(marks, path), totals: markTotals(marks.counts()) }, width);
  }

  /** The lines right under the header, never next to Pi's status line: the info line when on, then a prompt if one is open, else a notice or the help line. */
  private underHeader(width: number): string[] {
    const info = this.showInfo ? [this.theme.fg("dim", truncateToWidth(this.infoText(), width, "…"))] : [];
    if (this.prompt) return [...info, ...this.prompt.lines(width)];
    return [...info, this.notice ? this.theme.fg("warning", truncateToWidth(this.notice, width, "…")) : this.theme.fg("dim", truncateToWidth(this.help(), width, "…"))];
  }

  private help(): string {
    return helpLine({ layout: this.layout, actions: this.actions.length > 0, rules: !!this.rules, layoutPicker: this.layoutPicker, zoomed: this.lens.zoomed(), swiping: this.lens.swiping() });
  }

  /** Pixel size, file size and date modified of the selected image, or of both compared ones. */
  private infoText(): string {
    const { paths, index, pictures } = this.shown;
    const compared = this.layout === "compare" ? this.lens.compared(paths, index) : { left: index, right: undefined };
    return infoText([compared.left, compared.right].flatMap((i) => (i === undefined ? [] : [{ path: paths[i]!, facts: readFacts(paths[i]!, pictures.pixels(i)) }])));
  }

  private dispatch(action: CarouselAction): void {
    const { index } = this.shown;
    switch (action.type) {
      case "move": {
        const back = action.direction === "left" || action.direction === "up";
        if (this.stepPair(this.lens.pairAt + (back ? -1 : 1))) break;
        this.select(this.layout === "grid" ? moveInGrid(index, this.shown.paths.length, this.gridNow().columns, action.direction, this.shown.sectionStarts()) : index + (back ? -1 : 1));
        break;
      }
      case "first":
        if (!this.stepPair(0)) this.select(0);
        break;
      case "last":
        if (!this.stepPair(-1)) this.select(this.shown.paths.length - 1);
        break;
      case "page":
        this.select(pageTarget(this.shown.paths.length, this.gridNow(), index, action.step, this.shown.sectionStarts()));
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
        this.shown.mark(action);
        this.requestRender();
        break;
      case "actionMenu":
        this.prompt = new ActionMenu(this.theme, basename(this.shown.path()), this.actions, (chosen) => this.finish({ ...this.shown.result(this.layout), action: chosen }), () => this.closePrompt());
        this.requestRender();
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
      case "zoom":
      case "pan":
      case "swipe":
      case "divider":
      case "leave":
      case "open":
      case "copy":
        runLensAction(this.lensHost, action);
        this.requestRender();
        break;
      case "info":
        this.showInfo = !this.showInfo;
        this.requestRender();
        break;
      case "close":
        this.finish(this.shown.result(this.layout));
        break;
    }
  }

  /** In compare with the agent's pairs, shows pair `at` (wrapping) and selects its first image; false when there are none to step through. */
  private stepPair(at: number): boolean {
    if (this.layout !== "compare" || this.lens.swiping()) return false;
    const left = this.lens.pairTo(this.shown.paths, at);
    if (left === undefined) return false;
    this.select(left);
    return true;
  }

  /** Ends the carousel: deletes every Kitty picture it drew, then reports `result`. */
  private finish(result: CarouselResult): void {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.autoClose);
    this.lensHost.write?.(this.lens.ids.deleteSequence());
    this.done(result);
  }

  /** Selects image `i`; a zoomed picture of the previous image is deleted. */
  private select(i: number): void {
    const before = this.shown.path();
    this.shown.select(i);
    if (this.shown.path() !== before) this.lensHost.write?.(this.lens.endZoom());
    this.requestRender();
  }

  private setLayout(layout: Layout): void {
    this.layoutPicker = false;
    this.lensHost.write?.(this.lens.end());
    this.layout = layout;
    if (layout === "compare") this.shown.index = this.lens.pairTo(this.shown.paths, this.lens.pairAt) ?? this.shown.index;
    this.shown.userView.layout = layout;
    this.requestRender();
  }

  private resizeGrid(step: number): void {
    const now = this.gridNow();
    this.gridRequest = { columns: Math.max(1, now.columns + step), rows: Math.max(1, now.rows + step) };
    this.shown.userView = { ...this.shown.userView, ...this.gridRequest };
    this.requestRender();
  }

  /** The grid in use: the requested or automatic size, shrunk to fit the screen. */
  private gridNow(width = this.lastWidth, height = this.bodyRows()): GridShape {
    return fitGrid(gridShape(this.shown.paths.length, this.gridRequest), width, height);
  }

  private pageNow(): { page: number; pages: number } {
    const g = this.gridNow();
    return gridPage(gridRows(this.shown.paths.length, g.columns, this.shown.sectionStarts()), this.shown.index, g.rows);
  }

  private openQuery(): void {
    const rules = this.rules;
    if (!rules) return;
    const field: QueryField = new QueryField(this.theme, this.shown.userView.query ?? "", baseQuery(rules), (text) => this.applyQuery(text, field), () => this.closePrompt());
    this.prompt = field;
    this.requestRender();
  }

  private applyQuery(text: string, field: QueryField): void {
    if (!this.shown.applyQuery(text)) {
      field.notice = NO_IMAGES_MATCH;
      return;
    }
    this.lensHost.write?.(this.lens.end());
    this.closePrompt();
  }

  private openSave(): void {
    const rules = this.rules;
    if (!rules) return;
    const summary = describeView(currentView(rules, this.shown.userView, this.layout, this.gridRequest));
    this.prompt = new SavePrompt(this.theme, summary, saveChoices(rules), (target) => this.save(target), () => this.closePrompt());
    this.requestRender();
  }

  private save(target: SaveTarget): void {
    this.notice = saveView(this.rules!, target, currentView(this.rules!, this.shown.userView, this.layout, this.gridRequest));
    this.closePrompt();
  }

  private closePrompt(): void {
    this.prompt = undefined;
    this.requestRender();
  }

  /** Rows for the images: the screen less the header, the lines under it and Pi's own footer. */
  private bodyRows(): number {
    return Math.max(MIN_TILE_HEIGHT * 2, this.screenRows() - 5 - this.underHeader(this.lastWidth).length);
  }
}
