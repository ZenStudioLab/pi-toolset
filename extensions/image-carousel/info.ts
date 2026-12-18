import { statSync } from "node:fs";
import { basename } from "node:path";
import type { PixelSize } from "./rects.ts";

/** What the info line says about one image; a part that can't be found is left out. */
export interface ImageFacts {
  pixels?: PixelSize;
  bytes?: number;
  modifiedMs?: number;
}

/** The file's size and modification time, with its pixel size as given. */
export function readFacts(path: string, pixels: PixelSize | undefined): ImageFacts {
  try {
    const stat = statSync(path);
    return { pixels, bytes: stat.size, modifiedMs: stat.mtimeMs };
  } catch {
    return { pixels };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** `YYYY-MM-DD HH:mm` in the local time zone. */
export function formatModified(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** `1280×720 px · 84 KB · modified 2026-12-18 10:41`, with the parts that are known. */
export function factsText(facts: ImageFacts): string {
  const parts = [
    ...(facts.pixels ? [`${facts.pixels.widthPx}×${facts.pixels.heightPx} px`] : []),
    ...(facts.bytes === undefined ? [] : [formatBytes(facts.bytes)]),
    ...(facts.modifiedMs === undefined ? [] : [`modified ${formatModified(facts.modifiedMs)}`]),
  ];
  return parts.length ? parts.join(" · ") : "no information";
}

/** The info line for one or two images; with two (compare) each is led by its file name. */
export function infoText(images: { path: string; facts: ImageFacts }[]): string {
  if (images.length === 1) return factsText(images[0]!.facts);
  return images.map((image) => `${basename(image.path)}: ${factsText(image.facts)}`).join("  │  ");
}
