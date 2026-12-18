# Implementation Review: expand-image-carousel

- selected reviewer: web:grok/expert (same chat as the proposal review: https://grok.com/c/f5b98ba8-44b2-4391-8fae-df5a4261a51d)
- selected default implementation specialist: worker
- focus mode: focus
- orchestrator mode: orchestrator-led
- autonomous: off
- Session rename (Step 0) skipped: this session is the machine's `manager`.

## Wave 1 Review Sequence

WAVE_START /mnt/8CE085C2E085B2CE/Src/Tools/ZenStudioLab/pi-toolset=3d6e21d

## Round 1 - Implementation Assignments

- Wave 1; final gate reserved: 1.5 Wave 1 Oracle review gate (advisory only).
- A1: tasks 1.2, 1.3; owner worker (focus default); files: package-lock install (no tracked change), extensions/image-carousel/{carousel,keys,layouts,picture}.ts, test/image-carousel/render.test.ts.
- A2: task 1.1; owner Orchestrator (ADR); file docs/adr/0011-image-carousel-view-rules-and-placements.md, README design link.
- A3: task 1.4; owner Orchestrator (o-design); visual check, evidence under temp/ (ignored).

### Assignment results (round 1)

- A2 (task 1.1, Orchestrator): ADR-0011 written and linked from README; commit 4115c58.
- A1 (tasks 1.2, 1.3, worker via `claude-bridge/claude-sonnet-5-5`; the agent's configured `anthropic/claude-sonnet-5-5` is not in this Pi's model registry): `npm ci` exit 0; carousel.ts split into keys.ts (33 lines), layouts.ts (83), picture.ts (102), carousel.ts (195); new test/image-carousel/render.test.ts. Orchestrator re-ran: image-carousel tests 21/21 pass; `tsc --noEmit` has one error, pre-existing and outside this change (test/whimsical-activity imports host/pi, which is not checked out). Commit bb40a95.
- A3 (task 1.4, Orchestrator): PARTIAL. In Herdr (Kitty protocol), a 3 x 2 grid of 20 `.playwright-mcp` screenshots drew all six pictures in their tiles, including the four placed with cursor-up moves (evidence: temp/visual/shots/v1-grid.png, ignored). Moving through images and switching layouts was NOT verified: the stand-alone harness closed on stray escape input (an arrow sent through `hc send` arrived as Escape plus `[C`), and the screenshots also captured the user's active Herdr view, so testing in the user's live window stopped. Not yet checked in Ghostty. Needs a real Pi session check.
- A3 follow-up (2026-12-17): the user viewed the grid of 109 `.playwright-mcp` images through `image_carousel` in the real Pi session and replied "sound good". Caveat: that session had not run `/reload`, so it likely ran the pre-split code; the split is covered by the 21 passing tests (no behaviour change). Task 1.4 accepted on the user's word.

## Round 1 - Oracle Review

(web:grok/expert reply, verbatim body below)


Gate task reviewed: 1.5 Wave 1 Oracle review gate (advisory only).
Owner mapping reviewed: A1 (worker) tasks 1.2/1.3; A2 (orchestrator) task 1.1; A3 (orchestrator) task 1.4.

Inherited decisions: no-behavior-change split of carousel.ts; ADR-0011 for query-language override order + one-Kitty-image-per-line with cursor moves; visual multi-image check before wave 2; existing tests + new render smoke must pass.

Diagnosis: Wave 1 completed the ADR (linked from README), the module split (keys.ts 33 lines, layouts.ts 83, picture.ts 102, carousel.ts 195; all <300), and the render smoke test. keyAction and dispatch preserve the prior key map (1-4 layouts, Enter closes outside grid / spotlights in grid, +/- resize, Esc/q close). finalize() is unchanged. 21/21 image-carousel tests pass; typecheck error is pre-existing and out of scope. Static multi-image draw (3x2 grid, cursor-up placements) succeeded in Herdr.

Drift / contradiction check: Split matches design.md module layout and task 1.3 "no behaviour change". ADR matches design decisions on query order and placements. No key or output regressions visible in the extracted code versus the prior carousel.ts. README still documents current (pre-breaking) keys, correct for this wave.

Findings

Family: visual-verification-incomplete
Severity: P2
In-scope: YES
Evidence: docs/plans/reviews/expand-image-carousel-implementation-review.md "A3 (task 1.4...): PARTIAL. In Herdr ... drew all six pictures in their tiles, including the four placed with cursor-up moves ... Moving through images and switching layouts was NOT verified ... Not yet checked in Ghostty." Follow-up: user "sound good" on a session that "had not run /reload, so it likely ran the pre-split code." Task 1.4 required verification that "none stays behind after moving" plus Ghostty.
SUGGESTED_CORRECTION: Record an explicit residual-risk acceptance in the review log (static Herdr draw + structure tests suffice for wave 2) or complete a moving/switching check in a reloaded Pi session (or Ghostty) before wave 2 starts. No code change required if the risk is accepted.

No P0 or P1 findings. Coverage: full review of the wave diff, ADR, review log, tasks wave-1 section, and current carousel.ts / keys.ts / layouts.ts / picture.ts / canvas.ts. Could not inspect ignored temp/ screenshots, re-run tests, or observe Ghostty.

Need from main agent: none (P2 is non-blocking given the static evidence and passing tests).

PROPOSED_REVIEW_ACTION=PASS

### Caller Assessment (round 1)

- visual-verification-incomplete (P2): ACCEPT_NONBLOCKING. CORRECTION: residual risk accepted for wave 2. Evidence is the static Herdr 3x2 draw including cursor-up placements, the user's approval of the real-Pi grid, and 21 passing render and key tests covering the no-behaviour-change split. A moving and layout-switching check in a reloaded Pi session (and in Ghostty if available) moves to the final integration check.

REVIEW_ACTION=PASS
CONSENSUS_STATUS=APPROVED

## Wave 2 Review Sequence

WAVE_START /mnt/8CE085C2E085B2CE/Src/Tools/ZenStudioLab/pi-toolset=bdb7e71

## Round 1 - Implementation Assignments

- Wave 2; final gate reserved: 2.7.
- A1: tasks 2.1, 2.2, 2.3, 2.4, 2.6; owner worker (focus default); files: extensions/image-carousel/{query,prefs,view,layout,index}.ts, test/image-carousel/*, README.md Image Carousel section.
- A2: task 2.5; owner Orchestrator (o-design), after A1.

### Assignment results (wave 2, round 1)

- A1 (tasks 2.1-2.4, 2.6, worker): the first worker was cut off by a host restart; a second worker reviewed and finished its edits. query.ts, prefs.ts, view.ts, result.ts, section-aware grid rows, tool wiring, README view rules, tests (view, result, README config). Headless `pi -p` with a temporary preferences file returned 3 of 5 images and the three-part applied view with `colour:red` ignored. Caveat: the tool description's preference summary refreshes only on `/reload`. Commit eb9a8fc.
- A2 (task 2.5): code by worker (prompts.ts, viewedit.ts, headings and markers in layouts.ts, `/` and `S` in keys.ts, result.view from the user's keys), orchestrator check. 64/64 tests pass; tsc shows only the known whimsical-activity error. Commit c82570f. Orchestrator check in a hidden 120x40 terminal over the 109 `.playwright-mcp` images with `group:prefix`: section headings render (`── ave-maria · 1 ──`), `/batch1` narrowed the grid, `S` then `f` wrote a folder rule (query `group:prefix batch1`, grid 3x2) to a temporary XDG config, Escape closed. NOT checked on a real Kitty screen (the user was using the Herdr window); picture placement with headings moves to the final integration check. Observation: with `group:prefix` on this folder most sections hold one image, so a 3x2 grid shows about 2 images per page (38 pages).

### Wave 2 gate attempt (round 1), incomplete

- The machine rebooted at 00:05; the browser bridge and Chrome were restarted and the Grok chat reopened (tab 778148966, Expert).
- Three sends in the same chat each returned a reply that Grok ended mid-sentence (532, 915 and 333 characters; the page holds only that text and shows "finished responding"). No reply contained a PROPOSED_REVIEW_ACTION line, so no Oracle section is recorded for this round.
- The one finding received: live-query-prefill-mismatch (P2), the `/` field prefills only the user's part (`this.userView.query`) while the spec says "prefilled with the query in effect". Orchestrator note: the field also receives `baseQuery(rules)`; to be reconciled once a complete review exists.
- Gate 2.7 is not consumed. Waiting on the user's choice of how to complete it.

## Round 1 - Oracle Review

Source: web:grok/expert, fresh chat https://grok.com/c/9f5f7425-8da8-4896-ba57-e6a0550ff282 (the long review chat kept cutting replies off; the fresh chat cut the first part at 560 characters and gave the rest after "continue"). Both parts verbatim:

### Part 1
Gate 2.7 advisory review of completed wave 2 (A1 worker 2.1–2.4/2.6; A2 orchestrator 2.5). 64/64 tests pass; terminal checks covered headings, / narrow, S save.

P3 query-prefill wording
family: spec-match
severity: P3
in-scope: yes
evidence: carousel.ts new QueryField(..., this.userView.query ?? "", baseQuery(rules), ...) and README “prefilled with your own query; the terms you type are added to what preferences and the agent already apply”; spec says “prefilled with the query in effect”.
SUGGESTED_CORRECTION: none required

### Part 2

P3 Kitty picture placement
family: verification
severity: P3
in-scope: yes
evidence: review log “NOT checked on a real Kitty screen … picture placement with headings moves to the final integration check”; layouts.ts grid subtracts heading lines from tile height and filmstrip/sidebar mark section starts.
DEFERRED_REASON: render tests already assert width, single image header per line, and heading/marker text; full Kitty placement deferred to final integration as noted.

No P0/P1/P2. Preference writes occur only on explicit user S then f/d, are atomic, preserve other rules/unknown keys, and are never performed by the agent. Override order (defaults → longest-pattern preferences → agent → user keys), filter combination, and last-wins sort/group/layout/columns/rows match specs and tests. Wave-1 keys/rendering preserved except additive / and S.

PROPOSED_REVIEW_ACTION=PASS

### Caller Assessment

- spec-match / query-prefill wording (P3): ACCEPT_NONBLOCKING. The field already shows "already applied: <preferences and agent part>" beside the user's editable part (prompts.ts line 41), so the query in effect is visible. Fix applied to the owning artifact: the view-rules spec's Live filtering requirement now states this behaviour. No code change.
- verification / Kitty picture placement (P3): ACCEPT_NONBLOCKING, deferred to the final integration check as already recorded.

CORRECTION: openspec/changes/expand-image-carousel/specs/image-carousel-view-rules/spec.md Live filtering wording aligned with the implemented field.
REVIEW_ACTION=PASS
CONSENSUS_STATUS=APPROVED

## Wave 3 Review Sequence

WAVE_START /mnt/8CE085C2E085B2CE/Src/Tools/ZenStudioLab/pi-toolset=3f71675

## Round 1 - Implementation Assignments

- Wave 3; final gate reserved: 3.6.
- A1: tasks 3.1, 3.2, 3.3, 3.4 (code), 3.5; owner worker (focus default); files: extensions/image-carousel/*, test/image-carousel/*, README.md Image Carousel section, temp/visual harness (ignored).
- A2: task 3.4 check; owner Orchestrator (o-design), after A1.

### Assignment results (wave 3, round 1)

- A1 (tasks 3.1, 3.2, 3.3, 3.4 code, 3.5; worker): marks.ts, captions.ts, chrome.ts, types.ts; new key map in keys.ts (state object, `v` picker); captions and actions parameters; carouselAnswer in result.ts; README keys, marks, captions, actions; tests. 140/140 tests pass; tsc shows only the known whimsical-activity error. Headless `pi -p` accepted array and object captions plus actions and rejected 7 actions ("at most 6"). Worker decision accepted by the orchestrator: layout letters `v s` spotlight, `v f` filmstrip, `v b` sidebar, `v g` grid (the spec fixes only `v f`), kept in one table LAYOUT_LETTERS. Commit 70df8e3.
- A2 (task 3.4 check, orchestrator): NOT done in Herdr, because the user was active on the ThinkPad (idle 0.6 s at 08:16). Checked as text instead: a 3x2 grid over the 109 `.playwright-mcp` images after `p right x right 4 right 2` shows ✓, ✗, ★4 and ★2 badges on tile corners, captions "Zoomed score view" and "Browser raster preview" on tile edges, and header totals "marked ✓1 ✗1 ★2"; spotlight shows the caption under the image and Enter opens the two-item action menu; in a hidden 120x40 terminal, `p`, Right, `3`, Enter, Down, Enter closed the carousel with `action: use`, picked ave-maria-zoom.png and 3 stars on image 2. The real-screen look of marks, captions and the menu moves to the final integration check.

## Round 1 - Oracle Review

Source: web:grok/expert, chat https://grok.com/c/9f5f7425-8da8-4896-ba57-e6a0550ff282. The first part stopped after "P3 visual"; the continuation gave the rest but skipped that block's body. Both parts verbatim:

### Part 1
Round 1 - Oracle Review

Gate 3.6 advisory review of completed wave 3 (A1 worker 3.1–3.3/3.5 + 3.4 code; A2 orchestrator 3.4 text/hidden-terminal check). 140/140 tests pass; layout letters v s/v f/v b/v g accepted.

P3 sidebar layout letter
family: spec-match
severity: P3
in-scope: yes
evidence: spec “v followed by the layout's first letter”; review log “layout letters v s spotlight, v f filmstrip, v b sidebar, v g grid (the spec fixes only v f)”; chrome.ts LAYOUT_LETTERS and helpLine.
SUGGESTED_CORRECTION: none required—s conflicts with spotlight, b for “bar” is the practical choice already accepted by orchestrator; scenario only requires v f.

P3 visual

### Part 2

No P0/P1/P2. Pick/reject exclusivity, mark filters keeping the image until move, answer fields omitting unmarked images, captions (array/object), actions (max 6, Enter menu closes with result), and key map (digits as stars, Tab/Shift+Tab + v+letter, Enter per actions/grid, +/=/- kept, Esc leaves prompts first) match design.md and specs. / and S from wave 2 remain. Wave-1/2 regressions none observed.

PROPOSED_REVIEW_ACTION=PASS

### Caller Assessment

- spec-match / sidebar layout letter (P3): ACCEPT_NONBLOCKING. The spec said "the layout's first letter", which cannot hold for spotlight and sidebar. Fix applied to the owning artifact: the main carousel spec now lists `s`, `f`, `b`, `g` and `c` (compare, wave 4). No code change.
- verification / "P3 visual" (body not received): read as the real-screen check of marks, captions and the action menu, already recorded as deferred to the final integration check. ACCEPT_NONBLOCKING.

CORRECTION: openspec/changes/expand-image-carousel/specs/image-carousel/spec.md layout-letter wording aligned with keys.
REVIEW_ACTION=PASS
CONSENSUS_STATUS=APPROVED

## Wave 4 Review Sequence

WAVE_START /mnt/8CE085C2E085B2CE/Src/Tools/ZenStudioLab/pi-toolset=3b12cae

## Round 1 - Implementation Assignments

- Wave 4; final gate reserved: 4.5.
- A1: tasks 4.1, 4.2, 4.3 (code), 4.4; owner worker (focus default); files: extensions/image-carousel/*, test/image-carousel/*, README.md Image Carousel section, temp/visual harness (ignored).
- A2: task 4.3 check; owner Orchestrator (o-design), after A1.

### Supervisor decision (wave 4, A1)

- The worker found that Pi's main-screen renderer deletes Kitty image data (`a=d,d=I,i=ID`) for every id on a redrawn line, so "transmit once, then place with `a=p`" would show nothing after the first pan or swipe. Decision: each zoom or swipe line is one self-contained `a=T` transmission plus placement with the source-rectangle keys, its first header carrying `i=` and `r=` so Pi tracks it; ids stay stable per image; all ids are deleted on close. Rejected: hiding ids from Pi behind a decoy header (risk of stale pictures). design.md and ADR-0011 "transmit once" wording to be amended by the orchestrator after the worker reports the exact Pi code.

### Assignment results (wave 4, round 1)

- A1 (tasks 4.1, 4.2, 4.3 code, 4.4; worker): rects.ts, kitty.ts, lensblocks.ts, compare.ts, lens.ts, lensactions.ts, external.ts, info.ts, pairs.ts, shown.ts (shown-list state moved out of carousel.ts, now 298 lines); README; tests. 222/222 tests pass; tsc shows only the known whimsical-activity error. Worker decisions accepted: paired images are appended to the list (only pairs when no images/folder); selection is the pair's first image; swipe divider in tenths, 0-10, start 5, each image fitted on its own and cut at the divider column; zoom resets on selection, layout or query change; Esc and `q` leave zoom or swipe before closing; `z` only in spotlight, filmstrip, sidebar and `w` only in compare. Pi renderer evidence (pi-tui 1.10.0 tui-main-screen.js parseKittyImageHeader, deleteChangedKittyImages, terminal-image.js deleteKittyImage `a=d,d=I`) recorded; design.md, ADR-0011 and task 4.1 wording amended to the self-contained transmission per line. Commit 05c8291.
- A2 (task 4.3 check, orchestrator): placement check in print mode only. A before/after pair in compare shows two whole pictures side by side; `w` gives swipe 50% with source rectangles left x=0 w=607 and right x=608 w=582; `w right right` gives swipe 70% (left w=1073 of 1533, right x=1114 since the two images differ in shape and are cut at the same screen column); `w esc` returns to two whole pictures; spotlight `z right` gives one placement x=889 y=311 w=1185 h=623 at 2x panned right. NOT done: the real-screen check in Herdr (user active on the ThinkPad at 08:16 and 08:41), including that leaving zoom or swipe leaves no stale picture. Task 4.3 stays open until that check is done.

## Round 1 - Oracle Review

Source: web:grok/expert, chat https://grok.com/c/9f5f7425-8da8-4896-ba57-e6a0550ff282 (reply cut after the first finding's evidence; the continuation finished it). Both parts verbatim:

### Part 1
Round 1 - Oracle Review

Gate 4.5 advisory review of completed wave 4 (A1 worker 4.1–4.4; A2 orchestrator print-mode check). 222/222 tests pass; placement design amended to self-contained a=T+rect per redraw.

P3 real-screen Kitty verification
family: verification
severity: P3
in-scope: yes
evidence: review log “NOT done: the real-screen check in Herdr … including that leaving zoom or swipe leaves no stale picture. Task 4.3 stays open”;

### Part 2

DEFERRED_REASON: rectangle math, swipe splits (including differently shaped images), id delete on leave/close, and key routing (Esc/q leave zoom/swipe first; arrows pan or move divider) are unit-tested; print-mode placements confirmed; full Herdr stale-picture and visual check deferred as noted.

No P0/P1/P2. Zoom 1x/2x/4x + pan clamps, swipe tenths (0–10) with exact cover of source pixels, compare pairs (or selected+next), info line, detached o (no shell) and y (OSC 52) match specs and design.md (amended). Waves 1–3 keys, marks, query/S and view rules remain. Opener argument list and OSC sequence covered by tests.

PROPOSED_REVIEW_ACTION=PASS

### Caller Assessment

- verification / real-screen Kitty check (P3): ACCEPT_NONBLOCKING for the code. Task 4.3 stays unchecked until the orchestrator's real-screen check in Herdr (compare pair, swipe at two divider positions, 2x zoom panned right, no stale picture after leaving zoom or swipe), done when the user is away from the ThinkPad or in the final integration check.

REVIEW_ACTION=PASS
CONSENSUS_STATUS=APPROVED

## Wave 5 Review Sequence

WAVE_START /mnt/8CE085C2E085B2CE/Src/Tools/ZenStudioLab/pi-toolset=c3a5dd6

## Round 1 - Implementation Assignments

- Wave 5; final gate reserved: 5.5.
- A1: tasks 5.1, 5.4, and the album renderer code for 5.3 in both candidate forms (3-wide band and single-column fallback) behind one switch; owner worker (focus default).
- A2: task 5.2 spike and 5.3 choice and check; owner Orchestrator (o-design), after A1; needs the real screen in Herdr.

### Assignment results (wave 5, round 1)

- A1 (tasks 5.1, 5.3 code, 5.4; worker): watch.ts (fs.watch, 300 ms debounce, 2-second poll, stops on stop() or abort), live relisting in shown.ts keeping the selected path; album.ts with both forms behind ALBUM_FORM (default "column"; "band" = rows of 3 with the canvas line technique, falling back to column below 12 cells per thumbnail); `mode` parameter; README live folders and album mode. 243/243 tests pass; tsc shows only the known whimsical-activity error. Headless `pi -p` with mode album returned at once with the paths and "Interactive display is not available here." Commit 94792d9.
- Worker caveats accepted for now: band form drops a thumbnail shorter than 3 rows; an abort while the carousel is open stops only the watcher; result wording "The user's own query narrowed the view" is unchanged when a live change altered the list.
- A2 (5.2 spike, 5.3 choice): print-mode layout of both forms over the 109 `.playwright-mcp` images looks right (band: 3 per row with names under them; column: one thumbnail and name per row). NOT done: the real-screen scroll test in Herdr (user active on the ThinkPad at 08:55). Until it runs, the album keeps the "column" default, the form that does not depend on Pi tracking more than one picture per line; 5.2 and 5.3 stay open.

## Round 1 - Oracle Review

Source: web:grok/expert, chat https://grok.com/c/9f5f7425-8da8-4896-ba57-e6a0550ff282 (reply cut mid-word; the continuation finished it). Both parts verbatim:

### Part 1
Round 1 - Oracle Review

Gate 5.5 advisory review of completed wave 5 (A1 worker 5.1/5.3 code/5.4; A2 album spike 5.2 pending). 243/243 tests pass; ALBUM_FORM remains "column".

P3 album band-form spike
family: verification
severity: P3
in-scope: yes
evidence: review log “the album spike on a real screen (5.2) is not done yet … album keeps the ‘column’ form”; album.ts AL

### Part 2

BUM_FORM: AlbumForm = "column"` and bandRows (3-wide) unused until spike; design.md “If Pi crops or drops the second and third images of a band incorrectly, the album falls back to one thumbnail per band row”.
DEFERRED_REASON: column form uses only the single-image path already verified; albumDetails limits to 12, emits “N more”, applies view rules, returns immediately, and print-mode sentence is unchanged; full band-form Herdr check deferred as noted.

No P0/P1/P2. Live folder uses fs.watch + 300 ms debounce + 2 s poll, stops on close (done callback) and abort (signal), keeps selection or nearest, applies view rules to new files, ignores images-list/pairs-only carousels. Album matches spec (non-blocking, ≤12 + “N more”, view rules, captions, print-mode path). Waves 1–4 keys, marks, query/S, compare/zoom/swipe and preferences remain. Resource cleanup and selection-keeping covered by tests.

PROPOSED_REVIEW_ACTION=PASS

### Caller Assessment

- verification / album band-form spike (P3): ACCEPT_NONBLOCKING for the code. Tasks 5.2 and 5.3 stay unchecked until the real-screen scroll test in Herdr; if the band form shows correctly the orchestrator switches ALBUM_FORM to "band" in one line, otherwise "column" stays and is recorded.

REVIEW_ACTION=PASS
CONSENSUS_STATUS=APPROVED

### Real-screen check, first pass (Herdr on the ThinkPad, 13:03, user idle)

Screenshots (ignored): `temp/visual/realscreen/` (c1-c4 compare and swipe, z1-z4 spotlight zoom, a-* album). Run by the harnesses in their own Herdr spaces, closed after, the user's tab restored.
- Swipe 50%: correct (left half of the first picture, right half of the second, no gap). Leaving swipe (c4) and leaving zoom (z4): whole pictures back, no stale picture.
- Zoom 2x and 2x panned right: correct part shown.
- BUG fixed (commit 783f622): at 70% the second picture almost vanished, because the divider was measured across the whole area while the pictures were narrower than it. The divider is now measured across the columns the two pictures cover; new test `lensblocks.test.ts` fails on the old code. 244/244 tests.
- Open: the first draw in the harness (c1, z1) showed no picture until the first key; to be compared with a real Pi session, where the cell size is known before the tool opens.
- Album scroll inconclusive: too much filler pushed the album off screen; rerun with less filler.

### Real-screen check, second and third passes (Herdr on the ThinkPad, user idle; final integration)

Annotated report images (ignored): `temp/visual/report/` (1-swipe, 2-zoom, 3-pi-session, 4-album-band, 5-album-column); raw shots in `temp/visual/realscreen2/` and `realscreen3/`. Each run used its own Herdr space, closed after, the user's tab restored.
- Task 4.3: swipe after fix 783f622 cuts both pictures at 50% and 60%; leaving swipe and zoom leaves no stale picture. The blank first draw seen earlier happens only in the bare harness (no cell-size reply before the first render); in the real Pi session the grid showed pictures at once.
- Task 5.2/5.3 (album spike in a real Pi session): the 3-wide band misplaced its second and third thumbnails (shifted up, or blank), so the album keeps the single column (`ALBUM_FORM = "column"`): thumbnails beside names, "18 more", and pushing it off screen leaves nothing behind. Herdr's scroll command did not scroll Pi's view back, so scrolling back into the album was not seen. README, tool description, spec and design.md now say one thumbnail per row.
- Task 6.1 (real Pi session, temporary preferences with a `**/.playwright-mcp` folder rule): the carousel opened as the rule's 3×2 grid grouped by prefix; the user's `/` query `rank2` narrowed 30 to 12; pick and 3 stars marked; `v c` compare, swipe, Esc, close. The agent quoted the pick, the 3 stars and the three-part view. BUG fixed (commit 4102379): the agent guessed the opening layout ("default spotlight"); the result now names it. `npm run check` stops only at the known unrelated whimsical-activity type error; the 244 carousel tests pass.
- Not done: a Ghostty check (no Ghostty here).
