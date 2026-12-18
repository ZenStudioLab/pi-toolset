import { basename, dirname, extname } from "node:path";

/** What the query language needs to know about one image. */
export interface ImageEntry {
  path: string;
  mtimeMs: number;
  size: number;
  caption?: string;
}

/** The marks the user set in this carousel, as far as `picked`, `stars>=3` and friends need them. */
export interface MarkLookup {
  isPicked(path: string): boolean;
  isRejected(path: string): boolean;
  isSelected(path: string): boolean;
  stars(path: string): number;
}

export const SORTS = ["name", "newest", "oldest", "size"] as const;
export type SortKey = (typeof SORTS)[number];
export const GROUPS = ["prefix", "day", "folder", "caption", "none"] as const;
export type GroupKey = (typeof GROUPS)[number];

/** A moment given as an age back from now (`2h`) or as a local date (`2026-12-01`). */
export type When = { age: number } | { at: number };

export type KeepTerm =
  | { kind: "name"; text: string }
  | { kind: "after"; when: When }
  | { kind: "before"; when: When }
  | { kind: "mark"; mark: "picked" | "rejected" | "selected" }
  | { kind: "stars"; op: ">=" | "="; value: number };

/** A parsed view query: images must match every keep term and no drop term. */
export interface Query {
  keep: KeepTerm[];
  /** File-name fragments (lowercase) that remove an image. */
  drop: string[];
  sort?: SortKey;
  group?: GroupKey;
  /** Terms that were not understood, as typed. */
  ignored: string[];
}

export interface Section {
  title: string;
  /** Index of the section's first image in the shown list. */
  start: number;
  count: number;
}

export interface QueryResult {
  entries: ImageEntry[];
  /** Empty when the query has no `group:` term or says `group:none`. */
  sections: Section[];
}

const AGE_UNITS_MS: Readonly<Record<string, number>> = { m: 60_000, h: 3_600_000, d: 86_400_000 };
export const NO_CAPTION = "no caption";

export function emptyQuery(): Query {
  return { keep: [], drop: [], ignored: [] };
}

/** Parses a space-separated query. Unknown or malformed terms are collected in `ignored`. */
export function parseQuery(text: string): Query {
  const query = emptyQuery();
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    if (!parseTerm(raw, query)) query.ignored.push(raw);
  }
  return query;
}

/** True when the query has a term that depends on the marks, so marking an image can change what shows. */
export function usesMarks(query: Query): boolean {
  return query.keep.some((term) => term.kind === "mark" || term.kind === "stars");
}

/** Combines queries in order: filters add up, the last `sort:` and `group:` win. */
export function mergeQueries(queries: Query[]): Query {
  const merged = emptyQuery();
  for (const q of queries) {
    merged.keep.push(...q.keep);
    merged.drop.push(...q.drop);
    merged.ignored.push(...q.ignored);
    if (q.sort) merged.sort = q.sort;
    if (q.group) merged.group = q.group;
  }
  return merged;
}

/**
 * Filters, sorts and groups `entries`; without a `sort:` term the input order is kept. The image at
 * `keepPath` stays in even when the filters would drop it.
 */
export function applyQuery(entries: ImageEntry[], query: Query, options: { marks?: MarkLookup; now?: number; keepPath?: string } = {}): QueryResult {
  const now = options.now ?? Date.now();
  const kept = entries.filter((e) => e.path === options.keepPath || matches(e, query, options.marks, now));
  const sorted = query.sort ? sortEntries(kept, query.sort) : kept;
  return query.group && query.group !== "none" ? groupEntries(sorted, query.group) : { entries: sorted, sections: [] };
}

export function sortEntries(entries: ImageEntry[], sort: SortKey): ImageEntry[] {
  const byName = (a: ImageEntry, b: ImageEntry) =>
    basename(a.path).localeCompare(basename(b.path), undefined, { numeric: true, sensitivity: "base" }) || a.path.localeCompare(b.path);
  const order: Record<SortKey, (a: ImageEntry, b: ImageEntry) => number> = {
    name: byName,
    newest: (a, b) => b.mtimeMs - a.mtimeMs,
    oldest: (a, b) => a.mtimeMs - b.mtimeMs,
    size: (a, b) => b.size - a.size,
  };
  return [...entries].sort(order[sort]);
}

/** Puts images with the same group title together, sections in the order of their first image. */
function groupEntries(entries: ImageEntry[], group: GroupKey): QueryResult {
  const byTitle = new Map<string, ImageEntry[]>();
  for (const e of entries) {
    const title = groupTitle(e, group);
    const list = byTitle.get(title);
    if (list) list.push(e);
    else byTitle.set(title, [e]);
  }
  const sections: Section[] = [];
  const shown: ImageEntry[] = [];
  for (const [title, list] of byTitle) {
    sections.push({ title, start: shown.length, count: list.length });
    shown.push(...list);
  }
  return { entries: shown, sections };
}

function groupTitle(entry: ImageEntry, group: GroupKey): string {
  switch (group) {
    case "prefix": {
      const stem = basename(entry.path, extname(entry.path));
      return stem.replace(/[-_][^-_]*$/, "") || stem;
    }
    case "day":
      return localDate(entry.mtimeMs);
    case "folder":
      return dirname(entry.path);
    case "caption":
      return entry.caption?.trim() || NO_CAPTION;
    case "none":
      return "";
  }
}

function matches(entry: ImageEntry, query: Query, marks: MarkLookup | undefined, now: number): boolean {
  const name = basename(entry.path).toLowerCase();
  if (query.drop.some((text) => name.includes(text))) return false;
  return query.keep.every((term) => {
    switch (term.kind) {
      case "name":
        return name.includes(term.text);
      case "after":
        return entry.mtimeMs > resolveWhen(term.when, now);
      case "before":
        return entry.mtimeMs < resolveWhen(term.when, now);
      case "mark":
        return term.mark === "picked" ? !!marks?.isPicked(entry.path) : term.mark === "rejected" ? !!marks?.isRejected(entry.path) : !!marks?.isSelected(entry.path);
      case "stars": {
        const stars = marks?.stars(entry.path) ?? 0;
        return term.op === ">=" ? stars >= term.value : stars === term.value;
      }
    }
  });
}

function resolveWhen(when: When, now: number): number {
  return "age" in when ? now - when.age : when.at;
}

/** Adds the term to `query` and returns true, or returns false when it is not understood. */
function parseTerm(raw: string, query: Query): boolean {
  const term = raw.toLowerCase();
  const negated = term.startsWith("-");
  const body = negated ? term.slice(1) : term;
  if (!body) return false;

  const stars = /^stars(>=|=)(\d+)$/.exec(term);
  if (stars) {
    const value = Number(stars[2]);
    if (value > 5) return false;
    query.keep.push({ kind: "stars", op: stars[1] as ">=" | "=", value });
    return true;
  }
  if (/^stars[<>=]/.test(body)) return false;
  if (term === "picked" || term === "rejected" || term === "selected") {
    query.keep.push({ kind: "mark", mark: term });
    return true;
  }

  const colon = body.indexOf(":");
  if (colon < 0) {
    addName(query, body, negated);
    return true;
  }
  const key = body.slice(0, colon);
  const value = body.slice(colon + 1);
  if (key === "name") return value ? (addName(query, value, negated), true) : false;
  if (negated) return false;
  if (key === "sort" && (SORTS as readonly string[]).includes(value)) {
    query.sort = value as SortKey;
    return true;
  }
  if (key === "group" && (GROUPS as readonly string[]).includes(value)) {
    query.group = value as GroupKey;
    return true;
  }
  if (key === "after" || key === "before") {
    const when = parseWhen(value);
    if (!when) return false;
    query.keep.push({ kind: key, when });
    return true;
  }
  return false;
}

function addName(query: Query, text: string, negated: boolean): void {
  if (negated) query.drop.push(text);
  else query.keep.push({ kind: "name", text });
}

function parseWhen(value: string): When | undefined {
  const age = /^(\d+)([mhd])$/.exec(value);
  if (age) return { age: Number(age[1]) * AGE_UNITS_MS[age[2]!]! };
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!date) return undefined;
  const [y, m, d] = [Number(date[1]), Number(date[2]), Number(date[3])];
  const at = new Date(y, m - 1, d);
  return at.getFullYear() === y && at.getMonth() === m - 1 && at.getDate() === d ? { at: at.getTime() } : undefined;
}

/** `YYYY-MM-DD` in local time. */
function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
