# Proposal

## Why

The `image_carousel` tool (commits `224562a`, `35e809d`) lets the agent show several images in the chat in four layouts, but it only reports back which image the user stopped on. The user wants it to work as a two-way channel: mark, rate and pick images so the agent can act on the answer, compare before/after captures, read small screenshot text, find images in large folders, and have the view arranged by standing preferences plus per-call choices from the agent. Features are borrowed from apps people already know (Lightroom culling, Midjourney's grid actions, GitHub's image diff, Google Photos search, Quick Look, Finder per-folder view options, chat photo albums).

## What Changes

- **Curation.** Pick (`p`), reject (`x`), 0-5 star ratings and multi-select marks on any image, drawn on tiles and thumbnails. The tool result returns picked, rejected, rated and selected paths.
- **Captions.** The agent may pass a caption per image; captions show under the large image and on tiles.
- **Tile actions.** The agent may offer named actions (for example `use`, `vary`, `discard`); Enter on an image opens a menu of them, and the chosen action and image are returned, ending the carousel.
- **Compare.** A fifth layout, `compare`: two images side by side, from agent-given pairs or the current and next image, with a swipe mode that shows the left part of one image and the right part of the other, moved with the arrow keys.
- **Close looking.** Zoom (2x, 4x) and pan on the large image, an info line (pixel size, file size, date modified), `o` opens the image in the system viewer, `y` copies its path.
- **View rules.** One small query language for filter, sort and group (`name:fix56 -name:debug after:2h sort:newest group:prefix stars>=3`), typed live after `/`, passed by the agent as `query`, and stored in preferences.
- **Preferences.** A settings file `~/.config/pi-image-carousel/config.json` (honouring `$XDG_CONFIG_HOME`) with a default view and folder-pattern rules; the most specific match applies, the agent's per-call `query` overrides it for that call, and the user's live keys override both. `S` in the carousel saves the current view for the shown folder. The tool description lists the active preferences so the agent knows them. The agent never writes preferences unless the user asks.
- **Applied view in the result.** The tool result states the query that was in effect (preference, agent and live parts) so the agent can explain missing images.
- **Live folder.** While a folder carousel is open, new images that match the view appear without reopening.
- **Album mode.** `mode: "album"` posts a still grid of the images into the transcript and returns immediately, without blocking the agent; the default stays `interactive`.
- **Key changes (BREAKING).** Digits now set star ratings, so `1`-`4` no longer switch layouts; layouts move to Tab / Shift+Tab and a `v` layout picker. Enter no longer closes the carousel outside the grid: it opens the action menu when actions are given, opens the selected tile in spotlight in the grid, and otherwise does nothing; Esc and `q` close. The grid's `+`/`-` size keys stay.

## Capabilities

### New Capabilities

- `image-carousel`: showing images to the user in the chat: layouts (spotlight, filmstrip, sidebar, grid, compare), captions, curation marks and the returned answer, tile actions, zoom and info, external open and path copy, live folder updates, and the non-blocking album mode.
- `image-carousel-view-rules`: the filter, sort and group query language, the preference file with folder rules, override order between preferences, agent and user, saving from the carousel, and reporting the applied view.

### Modified Capabilities

None: the existing carousel shipped without a spec, so its current behaviour is captured in the new `image-carousel` capability.

## Impact

- Code: `extensions/image-carousel/` in this repository (`index.ts`, `carousel.ts`, `layout.ts`, `canvas.ts`, `images.ts`, plus new modules for the query language, preferences and album rendering) and `test/image-carousel/`.
- Tool contract: new optional parameters `captions`, `pairs`, `actions`, `query`, `mode`; the result text and `details` gain curation, action and applied-view fields. Existing calls keep working.
- Files: reads and, on the user's `S`, writes `~/.config/pi-image-carousel/config.json`. No network use. `o` runs the system opener (`xdg-open`, `open`), `y` writes the path to the clipboard with the terminal clipboard sequence (OSC 52).
- Terminals: multi-image layouts, compare and zoom need the Kitty graphics protocol (Herdr, Ghostty, Kitty, WezTerm); other terminals keep the current file-name fallbacks.
- Docs: the README section for Image Carousel.
