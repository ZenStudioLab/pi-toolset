import { basename } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { getCapabilities, Text, truncateToWidth, type Component } from "@earendil-works/pi-tui";
import { finalize, hjoin, textBlock, vjoin, type Block } from "./canvas.ts";
import { pictureBlock, PictureCache } from "./picture.ts";

/** The values of the tool's `mode` parameter. */
export const MODES = ["interactive", "album"] as const;

/**
 * How the album lays out its thumbnails:
 * - `band`: rows of three thumbnails, each on lines of its own (see `finalize` in canvas.ts);
 * - `column`: one thumbnail per row, with its name beside it, which uses only the plain single-image
 *   path that Pi's renderer crops correctly when the transcript scrolls.
 */
export type AlbumForm = "band" | "column";

/** The form the tool draws; chosen after trying both on a real screen (task 5.2 of the change). */
export const ALBUM_FORM: AlbumForm = "column";

/** An album shows at most this many images and says how many more there are. */
export const ALBUM_LIMIT = 12;

const BAND_COLUMNS = 3;
/** Band thumbnails are at most this many rows tall (the spec allows 12). */
const BAND_MAX_ROWS = 8;
const COLUMN_ROWS = 5;
/** Narrower thumbnails would be too short for three images to each take a line of their own. */
const MIN_BAND_THUMB_WIDTH = 12;

/** What the album renderer draws, kept in the tool result's `details`. */
export interface AlbumDetails {
  /** The images drawn, at most `ALBUM_LIMIT`, in order. */
  paths: string[];
  /** How many more images the view holds than are drawn. */
  more: number;
  /** Captions of the drawn images by path. */
  captions: Record<string, string>;
}

export function albumDetails(paths: string[], captions: ReadonlyMap<string, string>): AlbumDetails {
  const drawn = paths.slice(0, ALBUM_LIMIT);
  return {
    paths: drawn,
    more: paths.length - drawn.length,
    captions: Object.fromEntries(drawn.flatMap((p) => (captions.has(p) ? [[p, captions.get(p)!]] : []))),
  };
}

/** The album as lines: thumbnails with their names, then a "N more" line when images were left out. */
export function albumLines(album: AlbumDetails, cache: PictureCache, theme: Theme, width: number, form: AlbumForm = ALBUM_FORM, kitty = getCapabilities().images === "kitty"): string[] {
  const draw = { album, cache, theme };
  const thumbs = !kitty ? textRows(draw, width) : form === "band" && bandThumbWidth(width) >= MIN_BAND_THUMB_WIDTH ? bandRows(draw, width) : columnRows(draw, width);
  const lines = finalize(vjoin(thumbs));
  if (album.more) lines.push(theme.fg("muted", `${album.more} more`));
  return lines;
}

/** Tool result component: the album when the result has one, otherwise the result's text. */
export function renderAlbumResult(result: { content: { type: string; text?: string }[]; details?: unknown }, theme: Theme, last: Component | undefined): Component {
  const album = (result.details as { album?: AlbumDetails } | undefined)?.album;
  if (!album) return new Text(theme.fg("toolOutput", result.content.flatMap((c) => (c.type === "text" && c.text ? [c.text] : [])).join("\n")), 0, 0);
  return last instanceof AlbumView && last.album === album ? last : new AlbumView(album, theme);
}

export class AlbumView implements Component {
  readonly album: AlbumDetails;
  private readonly theme: Theme;
  private readonly form: AlbumForm;
  private readonly cache: PictureCache;

  constructor(album: AlbumDetails, theme: Theme, form: AlbumForm = ALBUM_FORM) {
    this.album = album;
    this.theme = theme;
    this.form = form;
    this.cache = new PictureCache(album.paths, theme);
  }

  render(width: number): string[] {
    return albumLines(this.album, this.cache, this.theme, width, this.form);
  }

  invalidate(): void {
    this.cache.clear();
  }
}

interface Drawing {
  album: AlbumDetails;
  cache: PictureCache;
  theme: Theme;
}

/** `3 name.png` or `3 caption`, cut to `width`. */
function label({ album, theme }: Drawing, i: number, width: number): string {
  const path = album.paths[i]!;
  return theme.fg("muted", truncateToWidth(`${i + 1} ${album.captions[path] ?? basename(path)}`, width, "…"));
}

function bandThumbWidth(width: number): number {
  return Math.floor((width - (BAND_COLUMNS - 1)) / BAND_COLUMNS);
}

/** Rows of three thumbnails, each with its label under it. */
function bandRows(draw: Drawing, width: number): Block[] {
  const thumbW = bandThumbWidth(width);
  const thumbH = Math.max(3, Math.min(BAND_MAX_ROWS, Math.floor(thumbW / 2)));
  const rows: Block[] = [];
  for (let first = 0; first < draw.album.paths.length; first += BAND_COLUMNS) {
    const cells: Block[] = [];
    for (let i = first; i < Math.min(first + BAND_COLUMNS, draw.album.paths.length); i++) {
      if (cells.length) cells.push(textBlock(1, [], thumbH + 1));
      cells.push(vjoin([pictureBlock(draw.cache, draw.theme, i, thumbW, thumbH), textBlock(thumbW, [label(draw, i, thumbW)])]));
    }
    rows.push(hjoin(cells));
  }
  return rows;
}

/** One row per image: the thumbnail, and its label and caption on the middle rows beside it. */
function columnRows(draw: Drawing, width: number): Block[] {
  const thumbW = width >= 40 ? 20 : Math.max(1, Math.floor(width / 2));
  const textW = Math.max(0, width - thumbW - 1);
  return draw.album.paths.map((path, i) => {
    const caption = draw.album.captions[path];
    const lines = ["", "", label(draw, i, textW), ...(caption ? [draw.theme.fg("dim", truncateToWidth(basename(path), textW, "…"))] : [])];
    return hjoin([pictureBlock(draw.cache, draw.theme, i, thumbW, COLUMN_ROWS), textBlock(1, [], COLUMN_ROWS), textBlock(textW, lines, COLUMN_ROWS)]);
  });
}

/** Without the Kitty protocol: one line per image. */
function textRows(draw: Drawing, width: number): Block[] {
  return draw.album.paths.map((_, i) => textBlock(width, [label(draw, i, width)]));
}
