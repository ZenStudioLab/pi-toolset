import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { albumDetails, ALBUM_LIMIT, MODES, renderAlbumResult } from "./album.ts";
import { Carousel, type CarouselResult } from "./carousel.ts";
import { captionMap } from "./captions.ts";
import { collectImages, describeImages } from "./images.ts";
import { LAYOUTS } from "./layout.ts";
import { resolvePairs, withPairImages } from "./pairs.ts";
import { loadPreferences, preferencesPath, preferredView, shownFolder } from "./prefs.ts";
import { appliedViewText, carouselAnswer, preferenceSummary, viewDetails } from "./result.ts";
import { buildView, mergeView, NO_IMAGES_MATCH } from "./view.ts";
import { watchImages } from "./watch.ts";

const QUERY_HELP =
  "`query` narrows and orders the images with space-separated terms: a word or `name:<text>` keeps names containing it, `-<word>` drops them, `after:2h` / `before:3d` / `after:2026-12-01` filter by date modified, `sort:name|newest|oldest|size`, `group:prefix|day|folder|caption|none`. The user's own preferences apply first and your `query` adds to them; unknown terms are ignored and reported in the result.";

const MAX_ACTIONS = 6;

/** An interactive carousel closes itself this long after it opened. */
const AUTO_CLOSE_MS = 5 * 60 * 1000;

const COMPARE_HELP =
  "`layout: \"compare\"` shows two images side by side: pass `pairs` (a list of two-path lists, e.g. [[\"before.png\", \"after.png\"]]; the user steps through them with Left and Right, and `w` swipes a divider across the two), or the selected image and the next one are compared. With only `pairs` (no `images` or `folder`) the carousel holds just the paired images. The user can also zoom (`z`), show file details (`i`), open the file (`o`) and copy its path (`y`).";

const MARKS_HELP =
  "The user can mark images while looking (`p` pick, `x` reject, `1`-`5` stars, Space select); the result lists the picked, rejected and selected paths and the star ratings. `captions` (an array matched to `images` by position, or an object keyed by path) shows a line under the large image and on each tile. `actions` (up to 6 `{ name, label }`) makes Enter open a menu for the selected image; choosing one closes the carousel and the result reports that action and image.";

const MODE_HELP = `\`mode: "album"\` does not open the carousel: it puts still thumbnails of the images, one per row beside its name (at most ${ALBUM_LIMIT}, with a line saying how many more) into the transcript and returns at once with the paths, for when the user should see the images but need not choose. The view rules apply to it. A carousel opened from a \`folder\` follows the folder while it is open: files added or removed appear within 2 seconds.`;

/**
 * `image_carousel` tool: the agent chooses it when several images should be shown to the user
 * (a folder of screenshots, design variants, before/after shots), and picks the layout that
 * suits them: spotlight, filmstrip, sidebar or an equal-tile grid. The user can switch layouts
 * while looking; the tool returns the image and layout they ended on.
 */
export default function imageCarousel(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "image_carousel",
    label: "Image carousel",
    description:
      "Show the user several images in the terminal, in one of five layouts: `spotlight` (one large image at a time, a dot bar), `filmstrip` (a large image above a row of thumbnails), `sidebar` (a large image beside a column of thumbnails), `grid` (equal tiles, `columns` × `rows` per page; automatic size when omitted) or `compare` (two images side by side). The user moves with the arrow keys and can switch layout with Tab or `v` and a letter. Give `images` (file paths) or a `folder` (its png, jpg, gif and webp files, sorted by name; default: the working directory). " +
      `${QUERY_HELP} ${MARKS_HELP} ${COMPARE_HELP} ${MODE_HELP} ${preferenceSummary(loadPreferences())} ` +
      "Returns when the user closes it, or when it closes by itself 5 minutes after opening, then reports the image and layout they ended on, with the view applied (from preferences, from you, from the user's keys).",
    promptSnippet: "Show several images to the user as a carousel, grid or before/after compare (spotlight, filmstrip, sidebar, grid, compare layouts)",
    promptGuidelines: [
      "Use image_carousel when the user should look through three or more images (a folder of screenshots, design variants, generated results) and compare or pick among them. For one image, or when you need to look at an image yourself, read the file instead.",
      "Choose image_carousel's layout: `grid` to compare many images side by side, `filmstrip` or `sidebar` to inspect one image while keeping the others in view, `spotlight` for large images seen one at a time, `compare` with `pairs` for before/after images. Use the layout and grid size (`columns`, `rows`) the user asks for.",
      "Never let image_carousel hold up work: use `mode: \"album\"` when the user only needs to see the images, and the interactive carousel only for a choice, after every step that does not need that choice. When it closes by itself, continue with your default and do not open it again.",
    ],
    parameters: Type.Object({
      mode: Type.Optional(Type.Union(MODES.map((m) => Type.Literal(m)), { description: "interactive (default): open the carousel and wait for the user; album: add still thumbnails of up to 12 images, one per row, to the transcript and return at once" })),
      folder: Type.Optional(Type.String({ description: "Folder of images to show; default: the working directory" })),
      images: Type.Optional(Type.Array(Type.String(), { description: "Image file paths, shown in this order" })),
      layout: Type.Optional(Type.Union(LAYOUTS.map((l) => Type.Literal(l)), { description: "Starting layout; default spotlight" })),
      columns: Type.Optional(Type.Integer({ minimum: 1, maximum: 12, description: "Grid layout: tiles per row" })),
      rows: Type.Optional(Type.Integer({ minimum: 1, maximum: 12, description: "Grid layout: rows of tiles per page" })),
      pairs: Type.Optional(Type.Array(Type.Array(Type.String(), { minItems: 2, maxItems: 2 }), { description: "Compare layout: pairs of image paths (before, after) the user steps through; the paired images are added to the shown list" })),
      captions: Type.Optional(
        Type.Union([Type.Array(Type.String()), Type.Record(Type.String(), Type.String())], {
          description: "Short text shown under the large image and on its tile: an array matched to the images by position, or an object keyed by image path",
        }),
      ),
      actions: Type.Optional(
        Type.Array(Type.Object({ name: Type.String({ description: "Returned to you when the user chooses it" }), label: Type.String({ description: "Shown to the user in the menu" }) }), {
          maxItems: MAX_ACTIONS,
          description: "Up to 6 things the user can do with an image: Enter opens this menu; the choice closes the carousel and is returned with the image",
        }),
      ),
      query: Type.Optional(Type.String({ description: "View rules for this call, e.g. `fix56d -debug after:2h sort:newest group:prefix`; added to the user's preferences" })),
    }),
    executionMode: "sequential",
    renderResult: (result, _options, theme, context) => renderAlbumResult(result, theme, context.lastComponent),

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      let paths: string[];
      const pairs = resolvePairs(params.pairs, ctx.cwd);
      const pairsOnly = pairs.length > 0 && !params.images?.length && !params.folder;
      const listFolder = () => withPairImages(collectImages({ folder: params.folder, cwd: ctx.cwd }), pairs);
      try {
        paths = withPairImages(pairsOnly ? [] : collectImages({ folder: params.folder, images: params.images, cwd: ctx.cwd }), pairs);
      } catch (error) {
        return { content: [{ type: "text", text: `Can't list images: ${error instanceof Error ? error.message : String(error)}` }], details: {} };
      }
      if (!paths.length) return { content: [{ type: "text", text: "No png, jpg, gif or webp images found." }], details: {} };
      const loaded = loadPreferences();
      const folder = shownFolder({ folder: params.folder, images: params.images, cwd: ctx.cwd });
      const preferences = preferredView(loaded.preferences, folder);
      const agent = { query: params.query, layout: params.layout, columns: params.columns, rows: params.rows };
      const applied = mergeView({ preferences, agent, user: {} });
      const note = loaded.notice ? `${loaded.notice}\n` : "";
      const captions = captionMap(params.captions, params.images?.length ? params.images : paths, ctx.cwd);
      const actions = (params.actions ?? []).filter((a) => a.name.trim()).slice(0, MAX_ACTIONS);
      const entries = describeImages(paths, captions);
      const shown = buildView(entries, applied);
      if (!shown) {
        return { content: [{ type: "text", text: `${NO_IMAGES_MATCH}: the view hides all ${paths.length} images.\n${note}${appliedViewText(applied)}` }], details: { listed: paths.length, view: viewDetails(applied), preferencesNotice: loaded.notice } };
      }
      const hidden = paths.length - shown.paths.length;
      const hiddenNote = hidden ? ` ${hidden} of ${paths.length} listed images were hidden by the view.` : "";
      if (ctx.mode !== "tui") {
        return {
          content: [{ type: "text", text: `Interactive display is not available here. ${shown.paths.length} images:\n${shown.paths.join("\n")}\n${hiddenNote}\n${note}${appliedViewText(applied)}` }],
          details: { paths: shown.paths, hidden, view: viewDetails(applied), preferencesNotice: loaded.notice },
        };
      }
      if (params.mode === "album") {
        const album = albumDetails(shown.paths, captions);
        const more = album.more ? `, ${album.more} more not drawn` : "";
        return {
          content: [{ type: "text", text: `Showed an album of ${shown.paths.length} images in the transcript (${album.paths.length} drawn${more}); it does not wait for the user. Images:\n${shown.paths.join("\n")}\n${hiddenNote}\n${note}${appliedViewText(applied)}` }],
          details: { album, paths: shown.paths, hidden, view: viewDetails(applied), preferencesNotice: loaded.notice },
        };
      }
      let stopWatching = () => {};
      const result = await ctx.ui.custom<CarouselResult>(
        (tui, theme, _kb, done) => {
          const carousel = new Carousel(shown.paths, theme, () => (tui as { terminal?: { rows?: number } }).terminal?.rows ?? 40, () => tui.requestRender(), (r) => (stopWatching(), done(r)), {
            layout: applied.layout,
            grid: { columns: applied.columns, rows: applied.rows },
            sections: shown.sections,
            ignored: applied.ignored,
            captions,
            actions,
            pairs,
            autoCloseMs: AUTO_CLOSE_MS,
            write: (data) => (tui as { terminal?: { write?: (data: string) => void } }).terminal?.write?.(data),
            rules: { entries, preferences, agent, preferencesFile: loaded.path, folder: params.images?.length ? undefined : folder },
          });
          if (!params.images?.length && !pairsOnly) stopWatching = watchImages(folder, listFolder, captions, (list) => carousel.relist(list), { signal });
          return carousel;
        },
      );
      const final = mergeView({ preferences: { query: applied.parts.preferences }, agent: { query: applied.parts.agent }, user: result.view ?? {} });
      return carouselAnswer({ listed: paths.length, shownPaths: shown.paths, result, final, preferencesNotice: loaded.notice });
    },
  });
}
