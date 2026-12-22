import type { CarouselResult } from "./types.ts";
import type { ActionChoice } from "./prompts.ts";
import { isSummaryEmpty, type MarkSummary } from "./marks.ts";
import type { FolderRule, LoadedPreferences } from "./prefs.ts";
import type { AppliedView } from "./view.ts";

const MAX_RULES_IN_SUMMARY = 8;

/** The applied view as structured fields for the tool result's `details`. */
export interface ViewDetails {
  /** Final query: every source's query, in order. */
  query: string;
  fromPreferences: string;
  fromAgent: string;
  fromUser: string;
  ignored: string[];
  layout?: string;
  columns?: number;
  rows?: number;
}

export function viewDetails(view: AppliedView): ViewDetails {
  return {
    query: view.queryText,
    fromPreferences: view.parts.preferences,
    fromAgent: view.parts.agent,
    fromUser: view.parts.user,
    ignored: view.ignored,
    ...(view.layout ? { layout: view.layout } : {}),
    ...(view.columns ? { columns: view.columns } : {}),
    ...(view.rows ? { rows: view.rows } : {}),
  };
}

/** The applied view in three parts (preferences, agent, user's keys), the final query and any ignored terms. */
export function appliedViewText(view: AppliedView): string {
  const part = (text: string) => (text ? `\`${text}\`` : "none");
  const lines = [
    `View query in effect: ${part(view.queryText)}`,
    `- from preferences: ${part(view.parts.preferences)}`,
    `- from the agent: ${part(view.parts.agent)}`,
    `- from the user's keys: ${part(view.parts.user)}`,
    `Opening layout (preferences, then the agent): ${openingLayout(view)}`,
  ];
  if (view.ignored.length) lines.push(`Ignored terms (not understood): ${view.ignored.join(" ")}`);
  return lines.join("\n");
}

/** The layout the carousel opened in, with the grid size when one was set; spotlight when nothing chose one. */
function openingLayout(view: AppliedView): string {
  const size = view.columns || view.rows ? `, ${view.columns ?? "auto"} × ${view.rows ?? "auto"}` : "";
  return view.layout ? `${view.layout}${size}` : `spotlight (default)${size}`;
}

/** What the user marked and chose, as structured fields for `details`; every mark list is present, empty when unused. */
export interface AnswerDetails extends MarkSummary {
  /** Name of the action that ended the carousel, with the path of the image it was chosen for. */
  action?: string;
  image?: string;
}

/** What the tool needs to answer after the user closed the carousel. */
export interface AnswerInput {
  /** Images listed before any view rule. */
  listed: number;
  /** Paths the carousel opened with, after the agent's and the preferences' rules. */
  shownPaths: string[];
  result: CarouselResult;
  /** The view in effect at close. */
  final: AppliedView;
  preferencesNotice?: string;
}

/** The tool result for an interactive carousel: text for the agent and the same data in `details`. */
export function carouselAnswer(input: AnswerInput): { content: { type: "text"; text: string }[]; details: Record<string, unknown> } {
  const { result, final, listed } = input;
  const paths = result.paths ?? input.shownPaths;
  const image = paths[result.index]!;
  const hidden = listed - input.shownPaths.length;
  const hiddenNote = hidden ? ` ${hidden} of ${listed} listed images were hidden by the view.` : "";
  const how = result.action ? `chose the action \`${result.action.name}\`, which closed the carousel,` : "closed the carousel";
  const who = result.timedOut ? "the carousel closed by itself after 5 minutes (the user did not close it; do not open it again or wait, continue the work)," : `the user ${how}`;
  const head = `Showed ${paths.length} images; ${who} in the ${result.layout} layout on ${image} (${result.index + 1} of ${paths.length}).${result.paths ? ` The user's own query narrowed the view from ${listed} listed images.` : hiddenNote}`;
  const text = [head, ...answerText(result.marks, result.action, image), `${input.preferencesNotice ? `${input.preferencesNotice}\n` : ""}${appliedViewText(final)}`].join("\n");
  return {
    content: [{ type: "text", text }],
    details: { paths, hidden: listed - paths.length, lastIndex: result.index, timedOut: result.timedOut ?? false, layout: result.layout, view: viewDetails(final), preferencesNotice: input.preferencesNotice, ...answerDetails(result.marks, result.action, image) },
  };
}

function answerDetails(marks: MarkSummary | undefined, action: ActionChoice | undefined, image: string): AnswerDetails {
  return { picked: [], rejected: [], selected: [], stars: {}, ...marks, ...(action ? { action: action.name, image } : {}) };
}

/** The lines that tell the agent what the user marked and chose; images without marks are not listed. */
function answerText(marks: MarkSummary | undefined, action: ActionChoice | undefined, image: string): string[] {
  const lines: string[] = [];
  if (action) lines.push(`Action chosen: \`${action.name}\` (${action.label}) on ${image}`);
  if (!marks || isSummaryEmpty(marks)) return lines;
  const group = (title: string, paths: string[]) => {
    if (paths.length) lines.push(`${title} (${paths.length}):`, ...paths.map((p) => `- ${p}`));
  };
  group("Picked", marks.picked);
  group("Rejected", marks.rejected);
  group("Selected", marks.selected);
  const rated = Object.entries(marks.stars);
  if (rated.length) lines.push(`Star ratings (${rated.length}):`, ...rated.map(([path, stars]) => `- ${stars} stars: ${path}`));
  return lines;
}

/** One paragraph for the tool description: which preferences were in effect when the session loaded. */
export function preferenceSummary(loaded: LoadedPreferences): string {
  if (loaded.notice) return `The user's preferences file was ignored: ${loaded.notice}`;
  const { default: base, folders } = loaded.preferences;
  if (!loaded.found || (!base && !folders.length)) return `The user has no view preferences (file: ${loaded.path}).`;
  const parts: string[] = [];
  if (base) parts.push(`default view ${describeView(base)}`);
  if (folders.length) {
    const shown = folders.slice(0, MAX_RULES_IN_SUMMARY).map((rule) => `\`${rule.pattern}\` ${describeView(rule)}`);
    if (folders.length > shown.length) shown.push(`${folders.length - shown.length} more`);
    parts.push(`folder rules: ${shown.join("; ")}`);
  }
  return `The user's view preferences (${loaded.path}, read when the session loads; /reload refreshes this text): ${parts.join(". ")}.`;
}

function describeView(view: Partial<FolderRule>): string {
  const bits = [
    view.query ? `query \`${view.query}\`` : "",
    view.layout ? `layout ${view.layout}` : "",
    view.columns ? `${view.columns} columns` : "",
    view.rows ? `${view.rows} rows` : "",
  ].filter(Boolean);
  return bits.length ? `(${bits.join(", ")})` : "(no settings)";
}
