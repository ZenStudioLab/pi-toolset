# Design

## Context

See proposal.md for motivation and the two specs for behaviour. The current extension (`extensions/image-carousel/`, about 610 lines) has:

- `images.ts`: listing and filtering files;
- `layout.ts`: pure layout math (grid shape, grid moves, windows, pages);
- `canvas.ts`: text blocks with image placements, and `finalize()`, which writes each Kitty image onto its own line and uses cursor-up/down moves when an image's top line already carries another image. Pi's main-screen renderer tracks and deletes only the first Kitty image id on a line, which is why each image needs its own line;
- `carousel.ts` (about 340 lines): state, key handling and rendering for four layouts;
- `index.ts`: the tool registration.

Constraints that shape the approach:

- Pi 1.10's TUI is the only renderer. Its `Image` component sizes and encodes one picture, and `terminal-image` exports `encodeKitty`, `renderImage`, `getCapabilities`, `getCellDimensions` and `getImageDimensions`. `encodeKitty` has no source-rectangle option, but Pi keeps the placement keys `x`, `y`, `w`, `h`, `c`, `r` and `i` when it re-places an image after scrolling (`KITTY_PLACEMENT_CONTROL_KEYS`), so a hand-built placement with a source rectangle survives Pi's redraws.
- No image-processing dependency is available or wanted: no blending, scaling or composing pixels in the extension. Zoom and swipe must come from the Kitty source rectangle.
- Extensions load as TypeScript through Node's type stripping in tests, so no parameter properties, enums or namespaces.
- `pi-toolset` keeps its dependencies at development pins; Node is 22.19 or newer.

## Goals / Non-Goals

**Goals:**

- Keep each module under 300 lines by splitting along responsibilities, so the 500-line split rule never triggers.
- Keep everything that is decidable without a terminal (query parsing, view building, preference merging, grouping, marks, result text, key-to-action mapping) in pure modules with unit tests.
- Keep the existing tool call shape working unchanged.

**Non-Goals:**

- No mouse input: Pi's main-screen mode leaves the mouse to the terminal.
- No image editing, deletion or renaming from the carousel.
- No sync of preferences between machines beyond what the user's own dotfiles do.
- No onion-skin compare: the Kitty protocol has no transparency control.

## Decisions

### Module layout

```
index.ts        tool registration, parameter schema, description with preference summary, result text
images.ts       listing, metadata (mtime, size, pixel size on demand), live-folder watcher
query.ts        query parsing and evaluation: filter, sort, group; ignored terms
prefs.ts        preference file path, read, validate, best folder rule, merge order, save
view.ts         builds the shown list and sections from images + marks + merged view
marks.ts        pick/reject/stars/selection state and their result summary
keys.ts         key -> action mapping per layout and mode (zoom, swipe, query field, menus)
carousel.ts     the component: state, action dispatch, header/help/notices, menus
layouts.ts      spotlight, filmstrip, sidebar, grid, compare renderers on top of canvas.ts
picture.ts      sized images, Kitty placements with source rectangles (zoom, swipe), caching
album.ts        the still grid for album mode, as a tool result renderer
canvas.ts       unchanged: blocks, joins, finalize
layout.ts       unchanged math, plus section-aware grid rows
```

Alternative considered: one larger `carousel.ts`. Rejected: it is already 340 lines before any feature.

### One query language, three sources

`query.ts` parses a string into `{ keep: Term[], drop: Term[], sort?, group?, ignored: string[] }`. The view is built as `merge(builtin, prefs.default, prefs.bestFolderRule, agent, live)`: keep and drop lists concatenate, `sort` and `group` take the last one given, `layout`, `columns` and `rows` take the last one given. Each source's raw query string is kept so the result can show the three parts. Alternative considered: separate structured parameters (`sort`, `filter`, `group`). Rejected: the user asked for rules that the user, the preferences and the agent all express the same way, and a string is also what the user types after `/`.

Mark terms (`picked`, `stars>=4`) evaluate against `marks.ts` at build time, so marking an image while such a filter is active updates the view; the selected image stays selected even when it would now be filtered out, until the user moves.

### Preferences file

`prefs.ts` follows the Speak extension's precedent (`$XDG_CONFIG_HOME/pi-speak/config.json`): `$XDG_CONFIG_HOME/pi-image-carousel/config.json`, else `~/.config/pi-image-carousel/config.json`.

```json
{
  "default": { "query": "sort:name" },
  "folders": [
    { "pattern": "**/.playwright-mcp", "query": "sort:newest group:prefix", "layout": "grid" },
    { "pattern": "~/Documents/gen-*", "layout": "grid", "columns": 2, "rows": 2 }
  ]
}
```

Patterns match with Node's `path.matchesGlob` after expanding a leading `~`; the longest matching pattern wins. The file is read when each carousel opens (cheap, and edits apply without `/reload`); the tool description's summary is built once at load and may be stale until `/reload`, which the description says. Saving (`S`) rewrites the file atomically (write to a temporary file in the same folder, then rename), keeps unknown keys, replaces a rule with the identical pattern, and appends otherwise. Alternative considered: a plain-English rule in the agent's rules folder. Rejected as the main mechanism because the agent may forget it and the carousel could not save to it; plain-English requests in chat still work because the agent turns them into `query`.

### Pictures, zoom and swipe

`picture.ts` produces `Placement`s for `canvas.ts`. Whole pictures keep using Pi's `Image` component (Kitty `a=T` transmit with `C=1`). Zoom and swipe build their own Kitty sequences: each line is one self-contained transmission and placement (`a=T,f=100,q=2,C=1,i=<id>,x,y,w,h,c,r` plus the data), where `x,y,w,h` is the source rectangle in pixels and `c,r` the cell size. Zoom 2x shows a rectangle half the image's width and height, centered on a pan point moved in steps of a quarter of the visible rectangle and clamped to the image. Swipe places two images on the same rows: the first with `w` = divider and its cell columns scaled to match, the second starting at the divider column with `x` = divider. Both rectangles come from `getCellDimensions()` and the picture's pixel size.

Pi's main-screen renderer frees the image data (`a=d,d=I,i=<id>`) for every id on a redrawn line (`deleteChangedKittyImages` in pi-tui `tui-main-screen.js`, which reads `i=` and `r=` from the first header only), so a placement-only `a=p` line would show nothing after the first pan or swipe. Each redraw therefore resends the data, as Pi's own `Image` does; ids stay stable per picture and role, the first header carries `i=` and `r=`, leaving zoom or swipe deletes their ids, and closing deletes every id. Alternative considered: hiding ids from Pi behind a decoy header and deleting placements by hand. Rejected: stale pictures on scroll or resize. Alternative considered: decode and crop pixels in JavaScript. Rejected: it needs a PNG/JPEG/WebP codec dependency and is slow for large screenshots.

### Placement on shared lines

`finalize()` stays the one place that writes sequences into lines. Compare and swipe put two images on the same rows, which `finalize()` already handles by moving the second image to the next free line with cursor moves. For swipe, two placements at the same top row take lines `row` and `row + 1`; the second uses a one-line cursor-up.

### Menus, query field and save prompt

Actions, the `v` layout picker, `S` save and the `/` query field are small states inside the carousel component, drawn in place of the help line (query field, one line) or as a short list above it (menus, at most 7 lines), using pi-tui's `Input` for the query text. They take the keys until confirmed or cancelled. Alternative considered: a second `ctx.ui.custom` overlay. Rejected: Pi hides images under overlays, which would blank the picture while the menu is open.

### Opening and copying

`o` runs `xdg-open` (Linux), `open` (macOS) or `cmd /c start` (Windows) detached with the path as one argument, never through a shell. `y` writes OSC 52 (`ESC ] 52 ; c ; <base64 path> BEL`) through the TUI's terminal writer. Neither blocks rendering; failures become a one-line notice for 3 seconds.

### Live folder

While a folder carousel is open, `images.ts` watches the folder with `fs.watch` and also re-lists it every 2 seconds when the watcher reports nothing (watchers miss events on some network and FUSE mounts). Changes are debounced 300 ms, then the view is rebuilt and the selected path is kept. The watcher and timer stop when the carousel closes or the tool's abort signal fires.

### Album mode

`mode: "album"` returns at once with `details.album` (paths, captions, applied view). A tool `renderResult` draws up to 12 images as a grid of thumbnails at most 12 rows tall per band, using the same `canvas.ts` blocks, with a trailing "N more" line. Album thumbnails are fixed in the transcript: their placement must survive scrolling, so a spike (task 5.2) renders a 3-wide band in Pi's transcript and scrolls it partly off screen. If Pi crops or drops the second and third images of a band incorrectly, the album falls back to one thumbnail per band row (a single column of small thumbnails), which uses only the plain single-image path Pi already crops correctly. Outcome (task 5.2, Herdr, real Pi session): the band misplaced its second and third thumbnails (shifted up or blank), so the album uses the single column (`ALBUM_FORM = "column"`).

### Key map

| Keys | Action |
| --- | --- |
| Left/Right, `h`/`l` | previous/next (pan when zoomed; move divider in swipe) |
| Up/Down, `k`/`j` | grid row / sidebar thumbnail (pan when zoomed) |
| Home/End, PgUp/PgDn | first/last, grid page |
| Tab / Shift+Tab, `v` + letter | layouts |
| `p`, `x`, `1`-`5`, `0`, Space | pick, reject, stars, clear stars, select |
| Enter | action menu when actions exist, else grid tile to spotlight |
| `z`, `w`, `i` | zoom, swipe, info line |
| `/`, `S` | query field, save view |
| `+`/`=`, `-` | grid: more or fewer tiles per row and column (kept from the current version) |
| `o`, `y` | open in viewer, copy path |
| Esc, `q` | close (or leave zoom, swipe, a menu or the query field first) |

Two key changes break current habits: the `1`-`4` layout keys are removed (digits are stars now), and Enter no longer closes the carousel outside the grid. The help line always lists the current keys, and README notes both changes.

## Risks / Trade-offs

- [Several images per line band are drawn with cursor moves, unverified on a real screen] -> task 1.2 checks it in Herdr and Ghostty before features build on it; the single-column fallback is defined for the album, and for the interactive grid a failure would be fixed in `finalize()` before wave 2.
- [Hand-built Kitty placements may not be tracked by Pi's renderer, leaving a stale zoomed or swiped picture] -> placements carry `i=` ids, which Pi's main-screen renderer deletes by id when the line changes; the visual check in wave 3 covers zooming, panning and leaving zoom.
- [Large folders: stat of every file on open and on each live update] -> one `statSync` per file is fast for hundreds of files; pixel sizes are read only for shown images.
- [`path.matchesGlob` is marked experimental on Node 22] -> it is stable in Node 24 (installed here); a tiny fallback matcher for `*` and `**` is used when it is missing.
- [OSC 52 is disabled in some terminals] -> the notice says the copy may need terminal clipboard permission; the path is also shown in the notice so it can be selected by hand.
- [The breaking key change surprises a user used to `1`-`4`] -> the help line lists keys, and README notes the change.

## Migration Plan

No data migration. Existing tool calls keep working. Rollback is reverting the change's commits; the preferences file is ignored by older versions.
