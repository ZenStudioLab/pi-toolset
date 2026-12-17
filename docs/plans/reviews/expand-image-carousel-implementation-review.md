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
