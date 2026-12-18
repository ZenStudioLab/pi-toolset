import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";
import { LAYOUT_LETTERS } from "./keys.ts";
import { LAYOUTS, type Layout } from "./layout.ts";

/** What the header line says about the selected image and the view. */
export interface HeaderInfo {
  path: string;
  /** Position of the selected image, counted from 0, among `count` shown. */
  index: number;
  count: number;
  layout: Layout;
  /** Grid page, counted from 0; only in the grid. */
  page?: { page: number; pages: number };
  /** Title of the selected image's section. */
  section?: string;
  /** Zoom, swipe or pair note, e.g. `zoom 2x`; empty when there is none. */
  status?: string;
  ignored: string[];
  /** The selected image's marks, e.g. `✓ ★4`. */
  badge: string;
  /** Totals of every mark, e.g. `✓2 ✗1`. */
  totals: string;
}

/** The header: file name, position, section, marks, ignored terms and layout, cut to `width`. */
export function headerLine(theme: Theme, info: HeaderInfo, width: number): string {
  const where = `${info.index + 1} / ${info.count}${info.page ? `  page ${info.page.page + 1} / ${info.page.pages}` : ""}`;
  const parts = [
    theme.fg("accent", basename(info.path)),
    theme.fg("muted", where),
    ...(info.section ? [theme.fg("muted", info.section)] : []),
    ...(info.status ? [theme.fg("accent", info.status)] : []),
    ...(info.badge ? [theme.fg("warning", info.badge)] : []),
    ...(info.totals ? [theme.fg("dim", `marked ${info.totals}`)] : []),
    ...(info.ignored.length ? [theme.fg("warning", `ignored: ${info.ignored.join(" ")}`)] : []),
    theme.fg("dim", info.layout),
  ];
  return truncateToWidth(parts.join("  "), width);
}

/** What decides the keys the help line lists. */
export interface HelpState {
  layout: Layout;
  actions: boolean;
  /** `/` and `S` work (the carousel knows the sources of its view). */
  rules: boolean;
  layoutPicker: boolean;
  zoomed: boolean;
  swiping: boolean;
}

/** The help line: the keys that do something now. */
export function helpLine(state: HelpState): string {
  if (state.layoutPicker) return `layout: ${LAYOUTS.map((l) => `${LAYOUT_LETTERS[l]} ${l}`).join(" · ")} · any other key cancels`;
  const { layout } = state;
  if (state.zoomed) return "←/→/↑/↓ or h/j/k/l pan · z next zoom · i info · o open · y copy · esc or q leave zoom";
  if (state.swiping) return "←/→ move the divider · w side by side · i info · o open · y copy · esc or q leave swipe";
  const move = layout === "grid" ? "arrows move · pgup/pgdn page · +/- tiles" : layout === "sidebar" ? "←/→ or ↑/↓ previous/next" : "←/→ previous/next";
  const enter = state.actions ? " · enter actions" : layout === "grid" ? " · enter spotlight" : "";
  const lens = layout === "compare" ? " · w swipe" : layout === "grid" ? "" : " · z zoom";
  return `${move}${enter}${lens} · p pick · x reject · 0-5 stars · space select · i info · o open · y copy${state.rules ? " · / filter · S save view" : ""} · tab or v+letter layout · esc close`;
}
