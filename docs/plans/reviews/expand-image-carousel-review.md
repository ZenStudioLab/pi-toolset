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
