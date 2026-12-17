import { readdirSync, statSync } from "node:fs";
import { extname, isAbsolute, join, resolve } from "node:path";

/** Formats Pi's terminal image component can show. */
export const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** Larger files are skipped: they are read whole and sent to the terminal as base64. */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export function mimeOf(path: string): string | undefined {
  return MIME_BY_EXTENSION[extname(path).toLowerCase()];
}

export interface CollectInput {
  folder?: string;
  images?: string[];
  cwd: string;
}

/**
 * The images to show, in order: the listed files if `images` is given, otherwise the image files
 * directly inside `folder` (default: `cwd`), sorted by name with numbers compared as numbers.
 * Relative paths resolve against `cwd`. Missing, unsupported and oversized files are dropped.
 */
export function collectImages({ folder, images, cwd }: CollectInput): string[] {
  const abs = (p: string) => (isAbsolute(p) ? p : resolve(cwd, p));
  const candidates = images?.length
    ? images.map(abs)
    : readdirSync(abs(folder ?? "."), { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(abs(folder ?? "."), e.name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  return candidates.filter((p) => {
    if (!mimeOf(p)) return false;
    try {
      const s = statSync(p);
      return s.isFile() && s.size <= MAX_IMAGE_BYTES;
    } catch {
      return false;
    }
  });
}
