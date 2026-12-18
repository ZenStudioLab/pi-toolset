import type { Theme } from "@earendil-works/pi-coding-agent";
import type { Layout } from "./layout.ts";
import { changeMarks, Marks, type MarkAction } from "./marks.ts";
import { PictureCache } from "./picture.ts";
import type { ViewSettings } from "./prefs.ts";
import type { Section } from "./query.ts";
import { carouselResult, type CarouselResult } from "./types.ts";
import { applyUserQuery, rebuildView, usesMarkTerms, type CarouselRules, type RebuiltView } from "./viewedit.ts";

/**
 * The images on screen and what decides them: the shown list with its sections, the selected
 * image, the marks, and the user's own view changes. Changing the list (a query, a mark under a
 * mark filter) rebuilds it through the carousel's rules.
 */
export class ShownImages {
  index = 0;
  paths: string[];
  sections: Section[];
  ignored: string[];
  pictures: PictureCache;
  /** What the user changed with keys: reported in the result. */
  userView: ViewSettings = {};
  readonly marks = new Marks();
  private readonly openedPaths: string[];
  private readonly rules?: CarouselRules;
  private readonly theme: Theme;
  /** The selected image was kept in a list a mark filter would now drop it from, until the user moves. */
  private keptByMark = false;

  constructor(paths: string[], theme: Theme, options: { sections?: Section[]; ignored?: string[]; rules?: CarouselRules }) {
    this.paths = paths;
    this.openedPaths = paths;
    this.sections = options.sections ?? [];
    this.ignored = options.ignored ?? [];
    this.rules = options.rules;
    this.theme = theme;
    this.pictures = new PictureCache(paths, theme);
  }

  path(): string {
    return this.paths[this.index]!;
  }

  sectionStarts(): number[] {
    return this.sections.map((s) => s.start);
  }

  /** Selects image `i`, wrapping at the ends. After a mark kept an image a filter would drop, the list is rebuilt first. */
  select(i: number): void {
    const n = this.paths.length;
    const target = ((i % n) + n) % n;
    if (this.keptByMark) {
      const rebuilt = this.rules && rebuildView(this.rules, this.userView, this.paths[target], this.marks);
      this.keptByMark = false;
      if (rebuilt) return this.adopt(rebuilt);
    }
    this.index = target;
  }

  /** Changes the selected image's marks; under a mark filter the image stays shown until the user moves. */
  mark(action: MarkAction): void {
    changeMarks(this.marks, action, this.path());
    const rules = this.rules;
    const rebuilt = rules && usesMarkTerms(rules, this.userView) ? rebuildView(rules, this.userView, this.path(), this.marks, true) : undefined;
    if (!rebuilt) return;
    this.keptByMark = true;
    this.adopt(rebuilt);
  }

  /** Rebuilds the shown list with the user's query `text`, keeping the selected image; false (nothing changed) when it keeps no image. */
  applyQuery(text: string): boolean {
    const next = applyUserQuery(this.rules!, this.userView, text, this.path(), this.marks);
    if (!next) return false;
    this.keptByMark = false;
    this.adopt(next);
    return true;
  }

  /** Shows a rebuilt list; the picture cache is rebuilt for its paths. */
  private adopt(next: RebuiltView): void {
    this.userView = next.user;
    this.paths = next.shown.paths;
    this.sections = next.shown.sections;
    this.index = next.shown.index;
    this.ignored = next.applied.ignored;
    this.pictures = new PictureCache(this.paths, this.theme);
  }

  result(layout: Layout): CarouselResult {
    return carouselResult({ index: this.index, layout, userView: this.userView, paths: this.paths, openedPaths: this.openedPaths, marks: this.marks });
  }
}
