import { savePreferences, type SaveTarget, type ViewSettings } from "./prefs.ts";
import type { SaveChoice } from "./prompts.ts";
import type { ImageEntry } from "./query.ts";
import { buildView, mergeView, type AppliedView, type ShownView } from "./view.ts";
import type { GridShape, Layout } from "./layout.ts";

/** The sources of the view, so the user's query can rebuild the shown list, and where `S` saves. */
export interface CarouselRules {
  /** Every image the view may show. */
  entries: ImageEntry[];
  preferences: ViewSettings;
  agent: ViewSettings;
  /** The preferences file `S` writes to. */
  preferencesFile: string;
  /** The shown folder, offered as an exact-path rule; absent for a list of images. */
  folder?: string;
}

/** The query that preferences and the agent already apply, under the user's own. */
export function baseQuery(rules: CarouselRules): string {
  return mergeView({ preferences: rules.preferences, agent: rules.agent, user: {} }).queryText;
}

/**
 * The view after the user sets their query to `text`, with `selectedPath` kept selected when it is
 * still shown. Undefined when nothing matches, so the caller keeps what it has.
 */
export function applyUserQuery(rules: CarouselRules, userView: ViewSettings, text: string, selectedPath: string | undefined): { user: ViewSettings; applied: AppliedView; shown: ShownView } | undefined {
  const { query: _replaced, ...rest } = userView;
  const user: ViewSettings = text.trim() ? { ...rest, query: text.trim() } : rest;
  const applied = mergeView({ preferences: rules.preferences, agent: rules.agent, user });
  const shown = buildView(rules.entries, applied, { selectedPath });
  return shown && { user, applied, shown };
}

/** What is on screen as one view: the query in effect, the layout and, in the grid, the size asked for. */
export function currentView(rules: CarouselRules, userView: ViewSettings, layout: Layout, gridRequest: Partial<GridShape>): ViewSettings {
  const { queryText } = mergeView({ preferences: rules.preferences, agent: rules.agent, user: userView });
  const size = layout === "grid" ? gridRequest : {};
  return { ...(queryText ? { query: queryText } : {}), layout, ...(size.columns ? { columns: size.columns } : {}), ...(size.rows ? { rows: size.rows } : {}) };
}

/** Where `S` can save: this folder when the carousel shows one, and always the default. */
export function saveChoices(rules: CarouselRules): SaveChoice[] {
  return [
    ...(rules.folder ? [{ key: "f", label: `this folder (${rules.folder})`, target: { pattern: rules.folder } }] : []),
    { key: "d", label: "the default for every folder", target: { default: true as const } },
  ];
}

/** A short description of a view for the save prompt. */
export function describeView(view: ViewSettings): string {
  return [view.query ? `query ${view.query}` : "no query", view.layout, view.columns ? `${view.columns}×${view.rows ?? "auto"}` : ""].filter(Boolean).join(", ");
}

/** Writes `view` to the preferences file; the line to show the user, which says where or why not. */
export function saveView(rules: CarouselRules, target: SaveTarget, view: ViewSettings): string {
  try {
    savePreferences(rules.preferencesFile, target, view);
    return `Saved ${"default" in target ? "as the default" : `for ${target.pattern}`} in ${rules.preferencesFile}`;
  } catch (error) {
    return `Not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
}
