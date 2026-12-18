import { resolve } from "node:path";
import { clipboardSequence, openInViewer, type Spawner } from "./external.ts";
import type { CarouselAction } from "./keys.ts";
import type { Lens } from "./lens.ts";

/** The keys that act on the selected image outside the layouts: zoom, swipe, leaving them, open and copy. */
export type LensAction = Extract<CarouselAction, { type: "zoom" | "pan" | "swipe" | "divider" | "leave" | "open" | "copy" }>;

/** What these actions need from the carousel. */
export interface LensHost {
  lens: Lens;
  /** Zoom and swipe need the Kitty graphics protocol. */
  kitty: boolean;
  /** Writes raw text to the terminal, when the carousel has a writer. */
  write?: (data: string) => void;
  /** Shows a one-line notice and draws again; safe to call later, from a callback. */
  notify: (text: string) => void;
  paths: () => string[];
  index: () => number;
  /** Starts the viewer; the real `spawn` when missing. Tests stand in for it. */
  spawner?: Spawner;
}

const NEEDS_KITTY = "needs a terminal with the Kitty graphics protocol";

/** Carries out `action`; the caller draws again afterwards. */
export function runLensAction(host: LensHost, action: LensAction): void {
  const { lens } = host;
  switch (action.type) {
    case "zoom":
      if (!host.kitty) return host.notify(`Zoom ${NEEDS_KITTY}`);
      return send(host, lens.cycleZoom());
    case "pan":
      return lens.panBy(action.direction);
    case "swipe":
      if (lens.swiping()) return send(host, lens.endSwipe());
      if (!host.kitty) return host.notify(`Swipe ${NEEDS_KITTY}`);
      if (lens.compared(host.paths(), host.index()).right === undefined) return host.notify("Swipe needs two images");
      return lens.startSwipe();
    case "divider":
      return lens.moveDivider(action.step);
    case "leave":
      return send(host, lens.end());
    case "open":
      return openInViewer(resolve(host.paths()[host.index()]!), host.notify, process.platform, host.spawner);
    case "copy":
      return copyPath(host, resolve(host.paths()[host.index()]!));
  }
}

function send(host: LensHost, data: string): void {
  if (data) host.write?.(data);
}

/** Sets the terminal clipboard to `path` with OSC 52; the notice shows the path in case the terminal ignores the sequence. */
function copyPath(host: LensHost, path: string): void {
  if (!host.write) return host.notify(`Can't copy: no terminal to write to. Path: ${path}`);
  try {
    host.write(clipboardSequence(path));
  } catch (error) {
    return host.notify(`Can't copy: ${error instanceof Error ? error.message : String(error)}. Path: ${path}`);
  }
  host.notify(`Copied path: ${path} (the terminal may need clipboard permission)`);
}
