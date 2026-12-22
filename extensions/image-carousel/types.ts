import type { ActionChoice } from "./prompts.ts";
import type { GridShape, Layout } from "./layout.ts";
import { isSummaryEmpty, type Marks, type MarkSummary } from "./marks.ts";
import type { ViewSettings } from "./prefs.ts";
import type { Section } from "./query.ts";
import type { CarouselRules } from "./viewedit.ts";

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
  /** Captions by path: under the large image and on the edge of tiles and thumbnails. */
  captions?: ReadonlyMap<string, string>;
  /** Up to 6 actions the user can choose for an image with Enter; the choice closes the carousel. */
  actions?: ActionChoice[];
  /** Pairs of image paths the compare layout shows, moved through with Left and Right; without them it shows the selected image and the next. */
  pairs?: readonly (readonly [string, string])[];
  /** Writes raw text to the terminal: the copy key's clipboard sequence and the commands that delete Kitty pictures go through it. */
  write?: (data: string) => void;
  /** The carousel closes by itself this long after it opened, so it never holds up the agent; without it, only the user closes it. */
  autoCloseMs?: number;
}

export interface CarouselResult {
  /** Index of the image selected when the user closed the carousel. */
  index: number;
  layout: Layout;
  /** What the user changed with keys while looking (their query, layout, grid size), for the applied view. */
  view?: ViewSettings;
  /** The shown list at close, present only when the user's query changed it; `index` points into it. */
  paths?: string[];
  /** What the user marked, present only when something is marked; lists follow the opened order. */
  marks?: MarkSummary;
  /** The action chosen from the Enter menu, which ended the carousel; `index` is its image. */
  action?: ActionChoice;
  /** The carousel closed by itself after `autoCloseMs`; the user did not close it. */
  timedOut?: true;
}

/** What the user ended on, in the form the tool returns; optional fields are present only when they apply. */
export function carouselResult(state: { index: number; layout: Layout; userView: ViewSettings; paths: string[]; openedPaths: string[]; markOrder?: string[]; marks: Marks }): CarouselResult {
  const listChanged = state.paths.length !== state.openedPaths.length || state.paths.some((p, i) => p !== state.openedPaths[i]);
  const marks = state.marks.summary(state.markOrder ?? state.openedPaths);
  return {
    index: state.index,
    layout: state.layout,
    ...(isSummaryEmpty(marks) ? {} : { marks }),
    ...(Object.keys(state.userView).length ? { view: { ...state.userView } } : {}),
    ...(listChanged ? { paths: state.paths } : {}),
  };
}
