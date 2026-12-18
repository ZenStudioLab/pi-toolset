import { isAbsolute, resolve } from "node:path";

/** What the agent may pass as `captions`: strings matched by position, or strings keyed by path. */
export type CaptionInput = string[] | Record<string, string>;

/**
 * Captions by absolute path. An array matches `listed` by position (the agent's `images` list, or
 * the folder's files in order); an object is keyed by path, relative paths resolving against `cwd`.
 * Blank captions and captions for images not listed are left out.
 */
export function captionMap(captions: CaptionInput | undefined, listed: string[], cwd: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!captions) return map;
  const abs = (p: string) => (isAbsolute(p) ? p : resolve(cwd, p));
  const known = new Set(listed.map(abs));
  const entries: [string, unknown][] = Array.isArray(captions) ? captions.map((text, i) => [listed[i] ?? "", text]) : Object.entries(captions);
  for (const [path, text] of entries) {
    const caption = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
    if (path && caption && known.has(abs(path))) map.set(abs(path), caption);
  }
  return map;
}
