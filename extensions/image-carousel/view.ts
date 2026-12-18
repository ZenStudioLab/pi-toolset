import { applyQuery, mergeQueries, parseQuery, type ImageEntry, type MarkLookup, type Query, type Section } from "./query.ts";
import { mergeSettings, type ViewSettings } from "./prefs.ts";

/** Shown when a query keeps no images. */
export const NO_IMAGES_MATCH = "No images match";

/** The three authors of a view, in override order: preferences, then the agent, then the user's keys. */
export interface ViewSources {
  preferences: ViewSettings;
  agent: ViewSettings;
  user: ViewSettings;
}

/** The merged view: what each source said, the final query and the layout choices. */
export interface AppliedView {
  query: Query;
  /** Final query text: every source's query, in order. */
  queryText: string;
  layout?: ViewSettings["layout"];
  columns?: number;
  rows?: number;
  /** Each source's own query text. */
  parts: { preferences: string; agent: string; user: string };
  ignored: string[];
}

/** The images that pass the view, in shown order, with their sections. */
export interface ShownView {
  entries: ImageEntry[];
  paths: string[];
  sections: Section[];
  /** First image index of each section; empty without sections. */
  sectionStarts: number[];
  /** Selected image, as an index into `entries`. */
  index: number;
}

/** Merges the sources: filters add up, the last `sort:`, `group:`, layout, columns and rows win. */
export function mergeView(sources: ViewSources): AppliedView {
  const texts = [sources.preferences.query ?? "", sources.agent.query ?? "", sources.user.query ?? ""].map((t) => t.trim());
  const query = mergeQueries(texts.map(parseQuery));
  const settings = mergeSettings(sources.preferences, sources.agent, sources.user);
  return {
    query,
    queryText: texts.filter(Boolean).join(" "),
    layout: settings.layout,
    columns: settings.columns,
    rows: settings.rows,
    parts: { preferences: texts[0]!, agent: texts[1]!, user: texts[2]! },
    ignored: query.ignored,
  };
}

/**
 * The shown list for `entries` under `applied`. The image at `selectedPath` stays selected when it
 * is still shown, otherwise the first image is; with `keepSelected` it is shown even when the filters
 * would drop it (marking an image under a mark filter). Returns undefined when no image matches, so the
 * caller can keep its previous view.
 */
export function buildView(
  entries: ImageEntry[],
  applied: AppliedView,
  options: { selectedPath?: string; marks?: MarkLookup; now?: number; keepSelected?: boolean } = {},
): ShownView | undefined {
  const { entries: shown, sections } = applyQuery(entries, applied.query, { marks: options.marks, now: options.now, keepPath: options.keepSelected ? options.selectedPath : undefined });
  if (!shown.length) return undefined;
  const at = options.selectedPath === undefined ? -1 : shown.findIndex((e) => e.path === options.selectedPath);
  return { entries: shown, paths: shown.map((e) => e.path), sections, sectionStarts: sections.map((s) => s.start), index: Math.max(0, at) };
}

/** The section that holds image `index`, if the view has sections. */
export function sectionOf(view: Pick<ShownView, "sections">, index: number): Section | undefined {
  return view.sections.find((s) => index >= s.start && index < s.start + s.count);
}
