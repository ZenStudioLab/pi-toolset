import { watch, type FSWatcher } from "node:fs";
import { describeImages } from "./images.ts";
import type { ImageEntry } from "./query.ts";

/** A burst of file events (a save writes several) is read once, this long after the last one. */
export const WATCH_DEBOUNCE_MS = 300;

/** The folder is also re-read this often, because watchers miss events on some network and FUSE mounts. */
export const WATCH_POLL_MS = 2000;

export interface WatchOptions {
  signal?: AbortSignal;
  debounceMs?: number;
  pollMs?: number;
}

/**
 * Calls `onChange` when `signature()` differs from its last value, soon after `folder` reports a
 * change (debounced) and at the latest on the next poll. A `signature` that throws (the folder is
 * gone) counts as an empty one. Returns a function that stops the watcher and both timers; the
 * abort signal stops it too. Nothing keeps running once stopped.
 */
export function watchFolder(folder: string, signature: () => string, onChange: () => void, options: WatchOptions = {}): () => void {
  const { signal, debounceMs = WATCH_DEBOUNCE_MS, pollMs = WATCH_POLL_MS } = options;
  let last = readSignature(signature);
  let stopped = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let watcher: FSWatcher | undefined;

  const check = () => {
    clearTimeout(debounce);
    debounce = undefined;
    if (stopped) return;
    const now = readSignature(signature);
    if (now === last) return;
    last = now;
    onChange();
  };

  const poll = setInterval(check, pollMs);
  const stop = () => {
    stopped = true;
    clearTimeout(debounce);
    clearInterval(poll);
    watcher?.close();
    signal?.removeEventListener("abort", stop);
  };

  try {
    watcher = watch(folder, { persistent: false }, () => {
      if (!stopped && !debounce) debounce = setTimeout(check, debounceMs);
    });
    watcher.on("error", () => watcher?.close());
  } catch {
    // No watcher here (folder missing, no inotify left): the poll still sees changes.
  }
  signal?.addEventListener("abort", stop, { once: true });
  if (signal?.aborted) stop();
  return stop;
}

/**
 * Watches `folder` for image files that joined, left or changed: whenever `list()` (the images the
 * carousel is showing from it) differs in paths, modification times or sizes, `onList` gets the
 * new entries. Returns the stop function of `watchFolder`.
 */
export function watchImages(
  folder: string,
  list: () => string[],
  captions: ReadonlyMap<string, string>,
  onList: (entries: ImageEntry[]) => void,
  options: WatchOptions = {},
): () => void {
  let entries: ImageEntry[] = [];
  const signature = () => {
    entries = [];
    entries = describeImages(list(), captions);
    return entries.map((e) => `${e.path}\0${e.mtimeMs}\0${e.size}`).join("\n");
  };
  return watchFolder(folder, signature, () => onList(entries), options);
}

function readSignature(signature: () => string): string {
  try {
    return signature();
  } catch {
    return "";
  }
}
