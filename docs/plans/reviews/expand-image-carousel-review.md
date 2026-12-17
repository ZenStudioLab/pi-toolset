# Plan Review: expand-image-carousel

## Handoff

- selected reviewer: web:grok/expert (inferred from `web:grok expert`: provider grok, model Expert; Grok has no effort control)
- selected default implementation specialist: worker
- focus mode: focus
- orchestrator mode: orchestrator-led
- The web Oracle is advisory only; the orchestrator (this session) owns every authoritative decision, edit, task completion and termination.
- autonomous: off
- round commits: on
- review mode: change_bundle

## Proposal context

- Scope: the user asked for every feature from the exploration (curation marks, captions, tile actions, compare and swipe, zoom, info, open and copy, view rules with preferences, live folder, album mode), and for filter, sort and group to be dynamic: user preferences plus agent per-call choices.
- Open question carried as a recorded default: where preferences live. The exploration recommended a settings file read by the extension (option A) and the user did not choose before running this command; the proposal uses option A and the user can override it.
- ADR check: needed. The change sets two precedents in this repository (one query language with a fixed override order across preferences, agent and user; several Kimi images per line band with cursor moves and source-rectangle placements). Task 1.1 writes ADR-0011 first, owned by the orchestrator, before implementation proceeds.
- Session rename (propose-loop Step 4.5) skipped: this session is the machine's `manager`, which peer machines and sync commands address by that name; renaming it to the change name would break that role.

## Frozen baseline

BASELINE_TARGET=openspec change expand-image-carousel (apply-ready bundle)
BASELINE_TARGET_REVISION=proposal b2aba6986842, specs/image-carousel 8935aef3bfb4, specs/image-carousel-view-rules 2e01618c478a, design fb3421df971f, tasks 64fb4a064173 (git hash-object)
BASELINE_SOURCE=openspec instructions apply --change expand-image-carousel --json contextFiles; existing code extensions/image-carousel at commit 35e809d
BASELINE_INCLUSION_PREDICATE=the five contextFiles and their fit to the existing extension code
BASELINE_EXCLUSIONS=other extensions and changes in this repository; the Herdr image-carousel mod in herdr-toolset

---

## Round 1 - Oracle Review

Inherited decisions (from baseline and artifacts): one query language with fixed override order (builtin → prefs → agent → live keys; keep/drop concatenate, sort/group last-wins); preferences in $XDG_CONFIG_HOME/pi-image-carousel/config.json (or ~/.config/...); Kitty placements with source rectangles and one image per line via cursor moves in finalize(); existing tool call shape preserved; breaking only called out for 1-4 layout keys; visual multi-image and Kitty checks owned by orchestrator before dependent waves; Oracle advisory per wave with frozen baseline and ≤4 rounds.

Diagnosis: The bundle is largely coherent and implementable against the current extension (four layouts, finalize() already forces one image/line, collectImages name-sort, TUI-only blocking). Specs, design module split, key map, and wave tasks align on query/prefs/marks/compare/zoom/album. Main gaps are incomplete breaking-change documentation and a silent key removal. Multi-image/Kitty risks are acknowledged with explicit pre-wave visual gates; no circular deps or untestable core paths. Non-included items (existing test bodies, Pi renderer source beyond design.md claims, package.json pins, Herdr/Ghostty availability) left as provisional.

Coverage: Full read of proposal, both specs, design, tasks, current extensions/image-carousel/{index,images,layout,canvas,carousel}.ts, and review-log baseline. Did not execute tests, inspect Pi source, or verify terminal graphics.

Findings

Family: breaking-key-changes
Severity: High
In-scope: YES
Evidence: proposal.md "## What Changes" lists only "BREAKING for the 1-4 layout keys" (digits become stars; layouts to Tab/Shift+Tab + v); specs/image-carousel/spec.md "Requirement: Tile actions" states "Without actions, Enter SHALL open the selected tile in spotlight in the grid layout and do nothing in other layouts"; current extensions/image-carousel/carousel.ts handleInput treats Enter as close (non-grid) or spotlight switch (grid).
SUGGESTED_CORRECTION: Expand the proposal breaking list (and README note) to include Enter: previously closed the carousel in non-grid layouts; now ignored unless actions are supplied (menu) or layout is grid (to spotlight). Confirm keys.ts (task 3.2) maps Enter only to those cases and that Esc/q remain the close keys. Update help text accordingly.

Family: key-map-silent-removal
Severity: Medium
In-scope: YES
Evidence: Current carousel.ts handleInput supports +/=/- to call resizeGrid in grid layout; design.md "Key map" table and tasks.md 3.2 ("Replace the key map with design.md's table") omit them; neither spec mentions dynamic grid resize.
SUGGESTED_CORRECTION: Explicitly decide and record: either restore +/- (and document in design key map + spec + README) or note the removal in proposal/tasks/README so the help line and tests do not imply it remains.

Family: multi-image-verification-timing
Severity: Low
In-scope: YES
Evidence: design.md "Risks / Trade-offs" flags unverified multi-image-per-band + cursor moves; tasks.md 1.4 requires orchestrator visual check (Herdr + Ghostty, annotated screenshots) and fix of finalize() before wave 2; 1.3 adds render smoke asserting ≤1 image/line.
SUGGESTED_CORRECTION: None required (gate exists). Optional: add a short note in the wave-1 Oracle gate that the visual result must be recorded before 1.5 reconciliation if any picture-stale failure appears.

No Critical findings. Remaining items (Node path.matchesGlob experimental fallback, album spike fallback, preference-summary staleness until /reload, OSC 52 notices) are already mitigated in design/tasks.

Need from main agent: none blocking; the two documentation/key decisions above are sufficient for a patch.

PROPOSED_REVIEW_ACTION=PATCH
### Web Oracle Provenance (round 1)
WEB_ORACLE: web:grok/expert; label=Model: Expert; chat=https://grok.com/c/f5b98ba8-44b2-4391-8fae-df5a4261a51d; tabs=1; bundle=~/Documents/expand-image-carousel-review/round-01; excluded=none (no secret-bearing files in scope; gitleaks clean); inferred_from=web:grok expert

---

## Caller Assessment — Round 1

### Review Mode
- `change_bundle`

### Convergence Mode
- `FULL`

### Review Subject
- expand-image-carousel

### Per-Issue Evaluation

#### Issue 1 — Enter change missing from the breaking list
- **Oracle Severity:** High
- **Caller Assessment:**
  - **Family:** `breaking-key-changes`
  - **In-scope:** `YES`
  - **GOVERNING_SOURCE:** OpenSpec proposal instruction "Mark breaking changes with **BREAKING**"; current shipped behaviour in extensions/image-carousel/carousel.ts (Enter closes outside the grid) and README.
  - **Decision:** `ACCEPT_BLOCKING`
  - **CORRECTION:** proposal BREAKING item now names the Enter change; design key-map note names both breaking changes; task 3.5 README note covers Enter.

#### Issue 2 — grid +/- keys silently dropped
- **Oracle Severity:** Medium
- **Caller Assessment:**
  - **Family:** `key-map-silent-removal`
  - **In-scope:** `YES`
  - **GOVERNING_SOURCE:** shipped user-facing behaviour documented in README ("change the grid size with `+`/`-`") and carousel.ts resizeGrid; the plan would remove it without a decision.
  - **Decision:** `ACCEPT_BLOCKING`
  - **CORRECTION:** keep the keys: added to the image-carousel Layouts requirement, the design key map and task 3.2; the proposal says they stay.

#### Issue 3 — multi-image verification timing
- **Oracle Severity:** Low
- **Caller Assessment:**
  - **Family:** `multi-image-verification-timing`
  - **In-scope:** `YES`
  - **GOVERNING_SOURCE:** none needed; the gate already exists (task 1.4).
  - **Decision:** `ACCEPT_NONBLOCKING`
  - **Notes:** no edit; task 1.4 already requires recording the visual result in the review log before the wave gate.

### Summary
- **Issues accepted blocking:** 2
- **Issues accepted nonblocking:** 1
- **Issues deferred out of scope:** 0
- **Issues rejected:** 0

### Caller Result
REVIEW_ACTION=PATCH
CONSENSUS_STATUS=NEEDS_REVISION
PATCH_BASELINE_REVISION=proposal 10c1dcd1b5ef, specs/image-carousel b1eec2f58cf5, specs/image-carousel-view-rules 2e01618c478a, design dc678c620be9, tasks 3a733ff4e961

### Notes for Oracle (next round)
- Fixed: Enter is now in the BREAKING item (proposal), the design key-map note, and task 3.5; grid `+`/`=`/`-` are kept (spec Layouts requirement, design key map, task 3.2, proposal).
- Focus: verify both fixes and sweep the whole bundle for regressions.
