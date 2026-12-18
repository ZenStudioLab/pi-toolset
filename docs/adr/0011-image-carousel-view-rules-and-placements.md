# ADR-0011: Image Carousel View Rules and Multi-Image Placements

**Status:** Accepted.
**Owner:** Orchestrator.
**Change:** [expand-image-carousel](../../openspec/changes/expand-image-carousel/design.md).

## Context

The `image_carousel` tool shows several images at once inside Pi's terminal interface and is growing filter, sort and group rules that the user, the user's saved preferences and the agent all set. Two decisions in that change set precedents for this repository.

First, the view has three authors. The user keeps standing preferences, the agent adds details for one call, and the user changes the view while looking. Without one shared form and a fixed order, the same request would be written three ways and conflicts would resolve unpredictably.

Second, Pi 1.10's main-screen renderer tracks and deletes only the first Kitty image on each line of text, and Pi hides images under overlays. A grid, a filmstrip, a side-by-side compare and a swipe all need several pictures on the same rows, and zoom and swipe need part of a picture, while the extension carries no image-processing dependency.

## Decision

1. **One query language, one order.** Filter, sort and group are written as one space-separated query (`name:fix56 -debug after:2h sort:newest group:prefix stars>=3`). The same string is typed after `/`, passed by the agent as `query`, and stored in preferences. The view is built as built-in defaults, then preferences (the default plus the longest matching folder rule), then the agent's call, then the user's keys. Filters from every step apply together; `sort`, `group`, `layout`, `columns` and `rows` take the last value given. The tool result reports each step's part so the agent can explain the view.
2. **Preferences in a file the extension owns.** `$XDG_CONFIG_HOME/pi-image-carousel/config.json` (default `~/.config/pi-image-carousel/config.json`), following the Speak extension's precedent. The extension reads it when a carousel opens and writes it only when the user saves a view with `S`. The agent never writes it.
3. **One Kitty image per line.** Every picture's sequence is written on a line of its own within the rows it covers; when its top line already carries another picture, the sequence goes on a lower line wrapped in cursor-up and cursor-down moves. All such writing happens in one function (`canvas.ts` `finalize()`).
4. **Parts of pictures by source rectangle.** Zoom and swipe send each picture line as one self-contained Kitty transmission and placement under a stable id, with the source rectangle (`x`, `y`, `w`, `h`) and cell size (`c`, `r`). Pi frees image data by id on every redraw, so the data is resent each time, as Pi's own image component does (amended during wave 4 of expand-image-carousel). Menus and the query field draw inside the carousel component, not as overlays.

## Alternatives Rejected

- Separate structured parameters for filter, sort and group: the user asked for rules everyone writes the same way, and the user types the query anyway.
- A plain-English rule in the agent's rules folder as the preference store: the agent may forget it and the carousel could not save to it. Plain-English requests in chat still work because the agent turns them into `query`.
- Several pictures per line: Pi would leave stale copies after the next change.
- Cropping and composing pixels in JavaScript: needs a codec dependency and is slow for large screenshots.
- Overlays for menus: Pi blanks pictures under overlays.

## Consequences

- New view features add query terms rather than parameters, and must say where they sit in the override order.
- Rendering that places more than one picture must go through `finalize()`; a renderer change in Pi that tracks several images per line would let this rule relax.
- Several pictures at once, zoom and swipe need the Kitty graphics protocol; other terminals show file names.
