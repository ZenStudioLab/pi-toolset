import { collectImages } from "./images.ts";

/**
 * The agent's `pairs` as absolute path pairs. A list that is not two paths, and a pair with a
 * missing or unsupported file, is dropped (as `collectImages` drops such files from `images`).
 */
export function resolvePairs(pairs: string[][] | undefined, cwd: string): [string, string][] {
  const out: [string, string][] = [];
  for (const pair of pairs ?? []) {
    if (pair.length !== 2) continue;
    const found = collectImages({ images: pair, cwd });
    if (found.length === 2) out.push([found[0]!, found[1]!]);
  }
  return out;
}

/** `listed` followed by the pairs' images it does not already hold, so every pair can be shown. */
export function withPairImages(listed: string[], pairs: readonly (readonly [string, string])[]): string[] {
  const all = [...listed];
  for (const path of pairs.flat()) if (!all.includes(path)) all.push(path);
  return all;
}
