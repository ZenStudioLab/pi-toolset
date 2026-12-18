Mode: focus + orchestrator-led. Default implementation specialist worker; reviewer web:grok/expert; autonomous off.

# Tasks

Owners: **Orchestrator** owns the ADR, spec corrections, decisions, every task marked `o-design` (rendering, layout and visual checks), reconciliation and completion. **worker** owns the other implementation tasks in grouped waves (focus). The web Oracle (`web:grok/expert`) is advisory only: it reviews each completed wave, cannot edit, assign, complete tasks or decide the branch. Tests for every task below run with `node --experimental-strip-types --test test/image-carousel/*.test.ts` from the repository root, once task 1.2 has installed the pinned development dependencies. Annotated screenshots go under the ignored `temp/` folder, never a tracked path.

## 1. Wave 1 - Decision record, groundwork and the multi-image check

- [x] 1.1 Write ADR-0011 in `docs/adr/0011-image-carousel-view-rules-and-placements.md` recording the one-query-language override order, the preference file location, and one Kitty image per line with cursor moves plus source-rectangle placements; verify it is listed in the README's design links. Owner: Orchestrator (ADR).
- [x] 1.2 Install the pinned development dependencies with `npm ci` and verify `npm run typecheck` and the existing image-carousel tests pass. Owner: worker.
- [x] 1.3 Split `carousel.ts` into `keys.ts`, `layouts.ts`, `picture.ts` and a slimmer `carousel.ts` as in design.md "Module layout", with no behaviour change; verify every file is under 300 lines, the existing 11 tests pass and a render smoke test (new, in `test/image-carousel/render.test.ts`) renders all four layouts at 80 and 160 columns with no line wider than the width and at most one image per line. Owner: worker.
- [x] 1.4 Visual check of several images per line band: show a 3 x 2 grid, a filmstrip and the sidebar of `.playwright-mcp` screenshots in Herdr and in Ghostty, move through 20 images and switch layouts; verify with annotated screenshots under an ignored folder that every picture sits in its tile and none stays behind after moving. Record the result in the review log; fix `finalize()` before wave 2 if it fails. Owner: Orchestrator (o-design).
- [x] 1.5 Wave 1 Oracle review gate (advisory only): the web Oracle `web:grok/expert` reviews the completed wave as a whole, not each task. The orchestrator reconciles every finding and alone decides `PASS`, `PATCH`, `REBUILD` or `HUMAN_DECISION`; at most four Oracle rounds and one rebuild per wave sequence; a terminal action is checked against the latest candidate revision and the frozen wave boundary.

## 2. Wave 2 - View rules and preferences

- [x] 2.1 Add `query.ts` (parse, filter, sort, group, ignored terms) with tests covering every term in the view-rules spec, `group:prefix` naming, last-wins sort and group, and unknown terms; verify the tests pass. Owner: worker.
- [x] 2.2 Add `prefs.ts` (path with `XDG_CONFIG_HOME`, read, validate, longest-pattern folder rule with `~` expansion, deepest common parent for image lists, merge order, atomic save keeping other rules) with tests using a temporary config folder, including a broken file; verify the tests pass. Owner: worker.
- [x] 2.3 Add `view.ts` building the shown list and sections from images, marks and the merged view, keeping the selected path; add section-aware grid rows to `layout.ts`; verify with tests for selection keeping, "No images match" and grid rows starting at section breaks. Owner: worker.
- [x] 2.4 Wire `query` into the tool parameters, the preference summary into the tool description, and the three-part applied view plus ignored terms into the result text and `details`; verify with a headless `pi -p` call that returns the applied view. Owner: worker.
- [x] 2.5 Draw section headings and markers, the `/` query field and the `S` save prompt in the carousel; verify in Herdr with annotated screenshots that a `group:prefix` grid shows headings, `/de` narrows the view, and `S` writes the rule (checked by reading the config file). Owner: Orchestrator (o-design).
- [x] 2.6 Update the README Image Carousel section with the query language, the preferences file example and the override order; verify the example config parses with `prefs.ts`. Owner: worker.
- [x] 2.7 Wave 2 Oracle review gate (advisory only): the web Oracle `web:grok/expert` reviews the completed wave as a whole, not each task. The orchestrator reconciles every finding and alone decides `PASS`, `PATCH`, `REBUILD` or `HUMAN_DECISION`; at most four Oracle rounds and one rebuild per wave sequence; a terminal action is checked against the latest candidate revision and the frozen wave boundary.

## 3. Wave 3 - Marks, captions, actions and the answer

- [x] 3.1 Add `marks.ts` (pick and reject excluding each other, 0-5 stars, selection, result summary) and the mark filter terms in `query.ts`; verify with tests for the spec's pick-and-reject scenario and the summary leaving out unmarked images. Owner: worker.
- [x] 3.2 Replace the key map with design.md's table in `keys.ts` (digits as stars, Tab/Shift+Tab and `v` + letter for layouts, Enter rules, grid `+`/`=`/`-` kept, Esc leaving inner states first); verify with key-mapping tests per layout and state. Owner: worker.
- [x] 3.3 Add `captions` and `actions` parameters, the result fields (picked, rejected, selected, stars, action and image) and their text; verify with tests on the result builder and a headless `pi -p` call with captions. Owner: worker.
- [x] 3.4 Draw marks on tiles, thumbnails and the header, captions under the large image and on tile edges, and the action menu; verify in Herdr with annotated screenshots of a grid with picked, rejected and starred tiles, a caption, and an action menu whose choice closes the carousel. Owner: Orchestrator (o-design).
- [x] 3.5 Update the README keys, marks, captions and actions, including the notes that `1`-`4` no longer switch layouts and Enter no longer closes the carousel outside the grid; verify every key listed in the README appears in `keys.ts`. Owner: worker.
- [x] 3.6 Wave 3 Oracle review gate (advisory only): the web Oracle `web:grok/expert` reviews the completed wave as a whole, not each task. The orchestrator reconciles every finding and alone decides `PASS`, `PATCH`, `REBUILD` or `HUMAN_DECISION`; at most four Oracle rounds and one rebuild per wave sequence; a terminal action is checked against the latest candidate revision and the frozen wave boundary.

## 4. Wave 4 - Compare, swipe, zoom, info, open and copy

- [ ] 4.1 Add source-rectangle placements in `picture.ts` (one self-contained transmission and placement per line under a stable id with `x,y,w,h,c,r`, delete ids on leaving zoom or swipe and on close) and pure helpers for zoom rectangles, panning clamps and swipe splits; verify with tests on the rectangle math and the generated placement controls. Owner: worker.
- [ ] 4.2 Add the info line (pixel size, file size, date modified), `o` (detached system opener, no shell) and `y` (OSC 52 through the terminal writer) with notices on failure; verify with tests on the opener argument list and the OSC 52 sequence. Owner: worker.
- [ ] 4.3 Add the `compare` layout with `pairs`, swipe and zoom rendering; verify in Herdr with annotated screenshots of a before/after pair, swipe at two divider positions, and 2x zoom panned right, and that leaving zoom or swipe leaves no stale picture. Owner: Orchestrator (o-design).
- [ ] 4.4 Update the README for compare, swipe, zoom, info, open and copy; verify the documented keys match `keys.ts`. Owner: worker.
- [ ] 4.5 Wave 4 Oracle review gate (advisory only): the web Oracle `web:grok/expert` reviews the completed wave as a whole, not each task. The orchestrator reconciles every finding and alone decides `PASS`, `PATCH`, `REBUILD` or `HUMAN_DECISION`; at most four Oracle rounds and one rebuild per wave sequence; a terminal action is checked against the latest candidate revision and the frozen wave boundary.

## 5. Wave 5 - Live folder and album mode

- [ ] 5.1 Add the live-folder watcher in `images.ts` (`fs.watch`, 2-second re-list fallback, 300 ms debounce, stop on close or abort); verify with a test that adds and removes files in a temporary folder and sees the list change within 2 seconds, and that nothing keeps running after close. Owner: worker.
- [ ] 5.2 Album spike: render a 3-wide band of thumbnails as a tool result in Pi's transcript and scroll it partly off screen in Herdr; record in the review log whether the grid band or the single-column fallback is used, with annotated screenshots. Owner: Orchestrator (o-design).
- [ ] 5.3 Add `mode: "album"` and the `album.ts` result renderer in the form 5.2 chose (at most 12 thumbnails, "N more" line, view rules applied); verify with a render test and a headless `pi -p` call that returns at once. Owner: Orchestrator (o-design).
- [ ] 5.4 Update the README for live folders and album mode; verify the documented `mode` values match the parameter schema. Owner: worker.
- [ ] 5.5 Wave 5 Oracle review gate (advisory only): the web Oracle `web:grok/expert` reviews the completed wave as a whole, not each task. The orchestrator reconciles every finding and alone decides `PASS`, `PATCH`, `REBUILD` or `HUMAN_DECISION`; at most four Oracle rounds and one rebuild per wave sequence; a terminal action is checked against the latest candidate revision and the frozen wave boundary.

## 6. Integration

- [ ] 6.1 Run `npm run check` and an end-to-end session in Herdr where the agent shows `.playwright-mcp` with a folder preference applied, the user filters, marks, compares and closes; verify the agent's reply quotes the marks and the applied view, with annotated screenshots kept under an ignored folder. Owner: Orchestrator (o-design).
