import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path, { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { isLayout, type Layout } from "./layout.ts";

/** The parts of a view that preferences, the agent and the user's keys can each set. */
export interface ViewSettings {
  query?: string;
  layout?: Layout;
  columns?: number;
  rows?: number;
}

export interface FolderRule extends ViewSettings {
  /** Glob matched against the shown folder's absolute path; a leading `~` is the home folder. */
  pattern: string;
}

export interface Preferences {
  default?: ViewSettings;
  folders: FolderRule[];
}

export interface LoadedPreferences {
  path: string;
  preferences: Preferences;
  /** True when the file exists and was used. */
  found: boolean;
  /** One line saying why the file was ignored. */
  notice?: string;
}

export type SaveTarget = { pattern: string } | { default: true };

const VIEW_KEYS = ["query", "layout", "columns", "rows"] as const;

/** `$XDG_CONFIG_HOME/pi-image-carousel/config.json`, falling back to `~/.config/pi-image-carousel/config.json`. */
export function preferencesPath(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const base = env.XDG_CONFIG_HOME?.trim() || join(home, ".config");
  return join(base, "pi-image-carousel", "config.json");
}

/** Reads the preferences file. A missing file means no preferences; an unreadable or invalid one is ignored with a notice. */
export function loadPreferences(file: string = preferencesPath()): LoadedPreferences {
  const none: Preferences = { folders: [] };
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { path: file, preferences: none, found: false };
    return { path: file, preferences: none, found: false, notice: `Preferences file ${file} ignored: ${errorMessage(error)}` };
  }
  const parsed = parsePreferences(text);
  if (!parsed.ok) return { path: file, preferences: none, found: false, notice: `Preferences file ${file} ignored: ${parsed.error}` };
  return { path: file, preferences: parsed.preferences, found: true };
}

/** Validates the file's text. Unknown keys are allowed; a wrong type for a known key makes the whole file invalid. */
export function parsePreferences(text: string): { ok: true; preferences: Preferences } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `not valid JSON (${errorMessage(error)})` };
  }
  if (!isRecord(raw)) return { ok: false, error: "the top level must be an object" };
  const preferences: Preferences = { folders: [] };
  if (raw.default !== undefined) {
    const view = checkView(raw.default, "default");
    if (typeof view === "string") return { ok: false, error: view };
    preferences.default = view;
  }
  if (raw.folders !== undefined) {
    if (!Array.isArray(raw.folders)) return { ok: false, error: "`folders` must be a list" };
    for (const [i, entry] of raw.folders.entries()) {
      const where = `folders[${i}]`;
      const view = checkView(entry, where);
      if (typeof view === "string") return { ok: false, error: view };
      const pattern = (entry as Record<string, unknown>).pattern;
      if (typeof pattern !== "string" || !pattern.trim()) return { ok: false, error: `${where}.pattern must be a non-empty string` };
      preferences.folders.push({ pattern, ...view });
    }
  }
  return { ok: true, preferences };
}

/** The view that applies to `folder`: `default`, then the matching rule with the longest pattern. */
export function preferredView(preferences: Preferences, folder: string, home: string = homedir()): ViewSettings {
  const rules = preferences.folders.filter((rule) => matchesPattern(folder, expandHome(rule.pattern, home)));
  const best = rules.reduce<FolderRule | undefined>((top, rule) => (!top || rule.pattern.length >= top.pattern.length ? rule : top), undefined);
  return mergeSettings(preferences.default ?? {}, best ?? {});
}

/** Later settings replace earlier ones, except queries, which add up so that filters from both apply. */
export function mergeSettings(...layers: ViewSettings[]): ViewSettings {
  const merged: ViewSettings = {};
  for (const layer of layers) {
    for (const key of ["layout", "columns", "rows"] as const) if (layer[key] !== undefined) Object.assign(merged, { [key]: layer[key] });
    if (layer.query?.trim()) merged.query = [merged.query, layer.query.trim()].filter(Boolean).join(" ");
  }
  return merged;
}

/** The folder a carousel shows: `folder` (default: `cwd`), or the deepest common parent of the `images`. */
export function shownFolder(input: { folder?: string; images?: string[]; cwd: string }): string {
  const abs = (p: string) => (isAbsolute(p) ? p : resolve(input.cwd, p));
  return input.images?.length ? commonParent(input.images.map(abs)) : abs(input.folder ?? ".");
}

/** The deepest folder that holds every file in `files` (absolute paths). */
export function commonParent(files: string[]): string {
  if (!files.length) return sep;
  const parts = files.map((f) => dirname(f).split(sep));
  const first = parts[0]!;
  let n = first.length;
  for (const p of parts) {
    let i = 0;
    while (i < n && i < p.length && p[i] === first[i]) i++;
    n = i;
  }
  return first.slice(0, n).join(sep) || sep;
}

export function expandHome(pattern: string, home: string = homedir()): string {
  return pattern === "~" || pattern.startsWith("~/") ? home + pattern.slice(1) : pattern;
}

/** `path.matchesGlob` (experimental on Node 22) when present, else a matcher for `*`, `**` and `?`. */
export function matchesPattern(target: string, pattern: string): boolean {
  const native = (path as { matchesGlob?: (p: string, glob: string) => boolean }).matchesGlob;
  return native ? native(target, pattern) : fallbackGlob(pattern).test(target);
}

export function fallbackGlob(pattern: string): RegExp {
  let source = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === "*" && pattern[i + 1] === "*") {
      const slash = pattern[i + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (c === "*") source += "[^/]*";
    else if (c === "?") source += "[^/]";
    else source += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

/**
 * Writes `view` as the default or as the rule for `target.pattern`, keeping every other rule and
 * unknown key, through a temporary file renamed over the original. A file that exists but is not
 * a JSON object is left alone and reported as an error.
 */
export function savePreferences(file: string, target: SaveTarget, view: ViewSettings): void {
  let raw: Record<string, unknown> = {};
  let existing: string | undefined;
  try {
    existing = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`Can't read ${file}: ${errorMessage(error)}`);
  }
  if (existing !== undefined) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(existing);
    } catch (error) {
      throw new Error(`${file} is not valid JSON, so it was left unchanged (${errorMessage(error)})`);
    }
    if (!isRecord(parsed) || (parsed.folders !== undefined && !Array.isArray(parsed.folders))) {
      throw new Error(`${file} does not look like a preferences file, so it was left unchanged`);
    }
    raw = parsed;
  }

  if ("default" in target) {
    raw.default = withView(isRecord(raw.default) ? raw.default : {}, view);
  } else {
    const folders = (raw.folders as unknown[] | undefined) ?? [];
    const at = folders.findIndex((r) => isRecord(r) && r.pattern === target.pattern);
    if (at >= 0) folders[at] = withView(folders[at] as Record<string, unknown>, view);
    else folders.push({ pattern: target.pattern, ...withView({}, view) });
    raw.folders = folders;
  }

  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, `${JSON.stringify(raw, null, 2)}\n`);
    renameSync(temp, file);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch {
      // The temporary file was never created.
    }
    throw error;
  }
}

/** A copy of `entry` whose view keys are replaced by `view`; other keys stay. */
function withView(entry: Record<string, unknown>, view: ViewSettings): Record<string, unknown> {
  const out = { ...entry };
  for (const key of VIEW_KEYS) delete out[key];
  for (const key of VIEW_KEYS) if (view[key] !== undefined) out[key] = view[key];
  return out;
}

/** The view fields of a `default` or rule object, or a one-line complaint. */
function checkView(value: unknown, where: string): ViewSettings | string {
  if (!isRecord(value)) return `${where} must be an object`;
  const view: ViewSettings = {};
  if (value.query !== undefined) {
    if (typeof value.query !== "string") return `${where}.query must be a string`;
    view.query = value.query;
  }
  if (value.layout !== undefined) {
    if (!isLayout(value.layout)) return `${where}.layout is not a known layout`;
    view.layout = value.layout;
  }
  for (const key of ["columns", "rows"] as const) {
    const n = value[key];
    if (n === undefined) continue;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 12) return `${where}.${key} must be a whole number from 1 to 12`;
    view[key] = n;
  }
  return view;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
