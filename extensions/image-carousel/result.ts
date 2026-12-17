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
  ];
  if (view.ignored.length) lines.push(`Ignored terms (not understood): ${view.ignored.join(" ")}`);
  return lines.join("\n");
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
