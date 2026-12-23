# Pi Toolset

ZenStudioLab's extensions and tools for [Pi](https://github.com/earendil-works/pi), the terminal coding agent. Each one is small, does one job, and loads only when you ask for it. This repository is not a distribution or fork of the Pi host.

## Extensions

Twelve extensions live here. Seven are part of this repository; five are separate repositories pulled in as [git submodules](#getting-the-code), so each can be used and versioned on its own. A sixth submodule, `extensions/pi-claude-bridge`, is a fork of the Claude bridge kept for [Compaction Model](#compaction-model).

| Extension | What it gives you | How you use it | Where it lives |
| --- | --- | --- | --- |
| [Whimsical Activity](#whimsical-activity) | A calm busy indicator with a playful word instead of a bare "Working…" | Automatic; flags `--activity-display`, `--activity-ascii`, `--no-whimsical-activity` | This repo, published to npm |
| [Subagent Profiles](#subagent-profiles) | A read-only viewer for saved subagent model profiles | `/subagents-show-profile [name]` | This repo, published to npm |
| [Session Title](#session-title) | Name the session, and the Herdr tab with it | `/title [name]` | This repo |
| [Session Delete](#session-delete) | Delete a session safely, via the system trash | `/delete-session` | This repo |
| [Tool Block Borders](#tool-block-borders) | Themed left rail around Bash call and output blocks | Automatic once loaded | This repo |
| [Compaction Model](#compaction-model) | Compaction summaries written by a model and thinking level you choose, with the chat model unchanged | `~/.pi/agent/compaction-model.json` | This repo |
| [Command Time Limit](#command-time-limit) | A main session cannot sit on a command for more than 60 seconds; subagents are not limited | Automatic once loaded | This repo |
| [Speak](#speak) | Hear answers aloud and dictate prompts by push-to-talk | `/speak`, `/talk`, `alt+t` | Submodule: [pi-speak](https://github.com/ZenStudioLab/pi-speak) |
| [pi-bookmark](#pi-bookmark) | A short, global list of sessions worth resuming | `/pin`, `/unpin`, `/bookmarks`, `ctrl+shift+b` | Submodule: [pi-bookmark](https://github.com/ZenStudioLab/pi-bookmark) |
| [Subscription Usage](#subscription-usage) | Your subscription quota across providers in one view | Automatic once loaded | Submodule: [pi-subscription-usage](https://github.com/ZenStudioLab/pi-subscription-usage) |
| [OpenCode Bridge](#opencode-bridge) | OpenCode models as an opt-in Pi provider | `/opencode-settings` | Submodule: [pi-opencode-bridge](https://github.com/ZenStudioLab/pi-opencode-bridge) |
| [OpenAI Codex Fast](#openai-codex-fast) | A priority-tier variant of the built-in `openai-codex` provider | Select `openai-codex-fast/<model>` | Submodule: [pi-openai-codex-fast](https://github.com/ZenStudioLab/pi-openai-codex-fast) |

Nothing here changes Pi on its own. An extension runs only after you load it (see [Loading an extension](#loading-an-extension)), and none of them edits your prompts, tools or provider requests unless its description below says so.

### Presentation

#### Whimsical Activity

Replaces Pi's generic "Working…" label with a calm animated indicator and a word picked from a bundled bank of 100 short words. On stock Pi it shows one word per agent loop beside Pi's native spinner and adds no timers or settings. On a patched host it adds saved settings, animation presets, word rotation and observed metadata. Flags: `--no-whimsical-activity`, `--activity-display normal|reduced|plain`, `--activity-ascii`. It does nothing in print, JSON, RPC or non-terminal sessions.

Full guide: [extensions/whimsical-activity](extensions/whimsical-activity/README.md). Install the published package with `pi install npm:@zenstudiolab/pi-toolset` (see [Installation](#installation)). The design history is in [ADR-0001](docs/adr/0001-hybrid-activity-compatibility.md), [ADR-0009](docs/adr/0009-native-activity-decoration.md) and the OpenSpec changes `add-whimsical-activity-indicator` and `add-stock-pi-activity-support`.

#### Tool Block Borders

Wraps Pi's Bash call and output in a single `┃` left rail with light padding, using the active theme's tool-background colors. The rail uses the theme's accent color normally and its error color when a command fails. Pi still runs Bash and renders its output, including streaming, truncation notices, timing and expansion, so the commands behave exactly as before. It covers Bash only, handles fullscreen, theme changes and narrow terminals, and skips itself with a warning if another extension already customizes Bash.

Source: [extensions/tool-block-borders](extensions/tool-block-borders). Design: OpenSpec change `add-themed-bash-block-borders`.

### Sessions

#### Session Title

`/title [name]` sets the session's name. Run it with no name to type one in a dialog. Inside Herdr, it also relabels the Herdr tab through the `herdr` command-line tool. Outside Herdr it only names the session and says so. Names are cut to one line of at most 120 characters, so a stray newline cannot reach the tab label. It needs an interactive session or an RPC client that supports dialogs.

Source: [extensions/session-title](extensions/session-title).

#### Image Carousel

Adds an `image_carousel` tool the agent can choose when you should look through several images (a folder of screenshots, design variants, generated results). The agent passes `images` (file paths, in order) or a `folder` (its png, jpg, gif and webp files, sorted by name; default: the working directory), and picks a layout, as in a video call:

- `spotlight`: one large image at a time, with a dot bar;
- `filmstrip`: a large image above a row of thumbnails;
- `sidebar`: a large image beside a column of thumbnails;
- `grid`: equal tiles, `columns` × `rows` per page (automatic when omitted: 4 → 2×2, 6 → 3×2, 9 → 3×3, up to 4×3);
- `compare`: two images side by side at the same height, each with its file name above it (before and after shots).

Ask the agent for a layout or grid size ("show them as a 3×2 grid") and it passes it on. Showing several images at once needs a terminal with the Kitty graphics protocol (Ghostty, Kitty, WezTerm, Herdr); elsewhere thumbnails and tiles show file names. It needs an interactive session; elsewhere it returns the list of paths. Not loaded by default: add `-e extensions/image-carousel/index.ts` or list it in the package's `pi.extensions`.

**Keys.** The line under the images always lists the keys that work now.

| Keys | Action |
| --- | --- |
| `←`/`→`, `h`/`l` | previous/next image (wraps at the ends); in compare with `pairs`, previous/next pair; zoomed: pan; swiping: move the divider |
| `↑`/`↓`, `k`/`j` | grid row, or sidebar thumbnail; zoomed: pan |
| `Home`/`End`, `PgUp`/`PgDn` | first/last image; grid page |
| `Tab`/`Shift+Tab`, `v` then `s`/`f`/`b`/`g`/`c` | next/previous layout; spotlight, filmstrip, sidebar (`b` for the bar, since `s` is spotlight), grid, compare |
| `p`, `x`, `1`-`5`, `0`, `Space` | pick, reject, star rating, clear stars, select |
| `Enter` | action menu when the agent gave actions, otherwise open the grid tile in spotlight |
| `/`, `S` | query field, save view |
| `+`/`=`, `-` | grid: more or fewer tiles per row and column |
| `z` | spotlight, filmstrip, sidebar: zoom the large image 1×, 2×, 4× |
| `w` | compare: swipe, which draws one picture cut at a divider; `w` again returns to side by side |
| `i` | show or hide the info line |
| `o`, `y` | open the image in the system viewer; copy its path |
| `Esc`, `q` | close (or leave zoom, swipe, the `v` layout letter, a menu, the query field or the save prompt first) |

Two keys changed from earlier versions: `1`-`4` no longer switch layouts (digits are star ratings now; use `Tab` or `v` and a letter), and `Enter` no longer closes the carousel outside the grid (close with `Esc` or `q`).

**Compare, swipe, zoom, info, open and copy.** The agent can pass `pairs`, a list of two-path lists (`[["before.png", "after.png"]]`) with `layout: "compare"`; `←`/`→` then step through the pairs and the header counts them. Without `pairs` compare shows the selected image and the next one. With `pairs` and no `images` or `folder`, the carousel lists just the paired images; a pair with a missing file is left out. `w` swipes: one picture across the full width, the first image's left part and the second image's right part, and `←`/`→` move the dividing line by a tenth of the width (`0%` to `100%` in the header and above the picture). `z` cycles the large image through 1×, 2× and 4× in the spotlight, filmstrip and sidebar layouts; while zoomed, the arrows and `h`/`j`/`k`/`l` pan by a quarter of the visible part and stop at the picture's edges, and choosing another image or layout resets the zoom. `Esc` or `q` leaves zoom or swipe first and a second press closes. Zoom and swipe show a part of the file through the terminal's Kitty graphics protocol, without processing the pixels, so they need a Kitty-protocol terminal; elsewhere they show a one-line notice. `i` shows a line with the pixel size, file size and date modified (of both images in compare). `o` opens the image in the system's default viewer (`xdg-open`, `open` or `start`) as a separate program that does not block the carousel, and `y` copies its absolute path with the terminal clipboard sequence (OSC 52; some terminals need clipboard access enabled in their settings, so the notice also shows the path). A failure shows a one-line notice and keeps the carousel open.

**Marks.** Mark the selected image with `p` (picked), `x` (rejected; picked and rejected exclude each other), `1`-`5` (stars, `0` clears) and `Space` (selected). Marks show on the image's tile or thumbnail (`✓` picked, `✗` rejected, `★4` stars, `◆` selected) and in the header, which also totals them, and they last only for that carousel. When you close it the agent is told the picked, rejected and selected paths and the star ratings by path; images without marks are not listed. The marks also work as query terms (`picked`, `stars>=4`, below): with such a filter on, an image you just marked stays shown until you move.

**Captions and actions.** The agent can pass `captions` (an array matched to its `images` by position, or an object keyed by path). A caption shows on one line under the large image and on the bottom edge of the image's tile or thumbnail, cut to fit, and `group:caption` groups by it. The agent can also pass up to 6 `actions` (each a `name` for the agent and a `label` for you): `Enter` then opens a menu inside the carousel for the selected image (`↑`/`↓` and `Enter`, or the action's number), and choosing one closes the carousel and tells the agent the action and the image. `Esc` closes only the menu.

**View rules.** The agent can pass a `query` that narrows, orders and groups the images, and you can keep standing preferences. A query is space-separated terms, matched without regard to case:

| Term | Meaning |
| --- | --- |
| `name:<text>` or a plain word | keep file names containing the text |
| `-name:<text>` or `-<word>` | drop file names containing the text |
| `after:<age or date>`, `before:<age or date>` | by date modified; ages are `<n>m`, `<n>h`, `<n>d` back from now, dates are `YYYY-MM-DD` |
| `sort:name`, `sort:newest`, `sort:oldest`, `sort:size` | order (name order compares numbers as numbers) |
| `group:prefix`, `group:day`, `group:folder`, `group:caption`, `group:none` | sections |
| `picked`, `rejected`, `selected`, `stars>=<n>`, `stars=<n>` | by marks set in the carousel |

Several keep terms must all match, and a later `sort:` or `group:` replaces an earlier one. Unknown terms are ignored and reported in the tool result, so the agent can tell you. `group:prefix` puts `fix56d-de-top.png` and `fix56d-de-bottom.png` in one `fix56d-de` section (the file name without extension and without its last `-` or `_` part); in the grid each section starts on a new row.

Preferences are read each time a carousel opens from `$XDG_CONFIG_HOME/pi-image-carousel/config.json` (`~/.config/pi-image-carousel/config.json` when `XDG_CONFIG_HOME` is unset). A rule's `pattern` is a glob matched against the shown folder's absolute path (`~` is your home folder; for an `images` list the shown folder is the images' deepest common parent). Of the matching rules the longest pattern applies, on top of `default`:

```json
{
  "default": { "query": "sort:name" },
  "folders": [
    { "pattern": "**/.playwright-mcp", "query": "sort:newest group:prefix", "layout": "grid", "columns": 3, "rows": 2 },
    { "pattern": "~/Pictures/**", "layout": "filmstrip" }
  ]
}
```

While looking, press `/` to open a query field inside the carousel, prefilled with your own query; the terms you type are added to what preferences and the agent already apply. Enter applies it (the list narrows, the selected image stays selected when it is still shown), Esc cancels, and a query that keeps no image leaves the view as it was and says "No images match". With `group:`, the grid shows each section under a heading and starts it on a new row, thumbnails mark where a section begins, and the header names the selected image's section. Press `S` to save what you see (the query in effect, the layout and, in the grid, the size you set) as the rule for the shown folder (`f`) or as the default (`d`); for an `images` list only the default is offered. Nothing is written until you press `f` or `d`, and the agent never writes the file: the save keeps your other rules and unknown keys.

A missing file means no preferences; a file that is not valid is ignored with a one-line notice in the tool result. Override order, each step replacing only what it names: built-in defaults, then preferences (`default` plus the best folder rule), then the agent's `query`, `layout`, `columns` and `rows` for that call, then your keys while looking. Filter terms from preferences and from the agent both apply. The tool description tells the agent which preferences were in effect when the session loaded, and every result states the applied view in three parts (preferences, agent, your keys) with the final query, so the agent can explain a missing image.

**Closes by itself.** An interactive carousel closes 5 minutes after it opens, so it never holds up the agent's work. Marks made until then are kept, and the agent is told that you did not close it.

**Live folders.** A carousel opened from a `folder` (or the working directory) follows that folder while it is open: image files added to it join the list, files removed leave it, and a changed file is shown again, all within 2 seconds. The view rules apply to the new files (a `-debug` filter hides a new `debug-3.png`; `sort:newest` puts a new screenshot first), and the selected image stays selected, or the nearest one is selected when it was deleted. The folder is watched with the operating system's file events, debounced by 300 ms, and re-read every 2 seconds in case the events are missed (network and FUSE mounts); both stop when you close the carousel or the call is aborted. A carousel opened from an `images` list, or from `pairs` alone, never changes. Marks on files that joined are reported when you close it.

**Album mode.** The agent passes `mode` as `"interactive"` (the default: open the carousel and wait for you) or `"album"`. With `mode: "album"` it does not open the carousel or wait for you: the tool result in the transcript is a still column of small thumbnails, each beside its name (at most 12 images, then a line such as `18 more`) and the agent gets the list of paths at once, for when you should see the images but have nothing to choose. The `query`, preferences and captions apply as in the carousel; there are no keys, the grid scrolls with the transcript, and without the Kitty graphics protocol it is a list of names. Like the carousel, album mode returns only the paths where there is no interactive terminal.

Source: [extensions/image-carousel](extensions/image-carousel). Design: [ADR-0011](docs/adr/0011-image-carousel-view-rules-and-placements.md) and the OpenSpec change `expand-image-carousel`.

#### Session Delete

`/delete-session` asks for confirmation, opens a fresh session, then moves the old transcript to the system trash. It never deletes permanently, refuses to run while a response is in progress, and checks that the file still belongs to the session you selected before touching it. It needs the `gio` command (from GLib) to reach the system trash, and an interactive session or an RPC client that supports confirmation dialogs.

Source: [extensions/session-delete](extensions/session-delete).

#### pi-bookmark

Pi's built-in `/resume` lists every session you ever started. pi-bookmark keeps a short, global list of the ones you want again. `/pin [note]` bookmarks the current session, `/bookmarks [query]` opens a picker of pinned sessions only, `/unpin` removes the pin, `/pin prune` drops pins whose files are gone, and `ctrl+shift+b` toggles the pin. The model can pin a session only when you ask it to.

A fork of [vaultboy001/pi-bookmark](https://github.com/vaultboy001/pi-bookmark), whose upstream is published on npm as `pi-bookmark`. Guide: [extensions/pi-bookmark](extensions/pi-bookmark/README.md).

#### Command Time Limit

In a main session, refuses a tool call that could hold the session for more than 60 seconds: `bash` without a `timeout` of at most 60, a blocking `bg_wait` or a `ctx_execute` without a `timeoutMs` of at most 60000 (`nonBlocking: true` and `background: true` are allowed), and every `ctx_batch`, which cannot state a limit. The refusal tells the model what to do instead. Subagent sessions are not limited. Calls made from codemode are checked the same way. The same tools reached through an MCP gateway are not checked.

Source: [extensions/command-time-limit](extensions/command-time-limit).

### Speech

#### Speak

Hear a Pi answer in a language you choose (default `vi`), or speak any text you type, through ElevenLabs or Deepgram Aura. Dictate a prompt by push-to-talk: `alt+t` sends it as soon as it is transcribed and `alt+shift+t` only adds the text to the composer for review. `alt+m` and `alt+i` turn a spoken command or skill name into text in the editor, and an optional setting lets you hold Space to dictate. Nothing is translated, spoken, recorded or sent anywhere unless you run `/speak` or `/talk`, press a shortcut, or turn on hold-Space. You supply your own provider keys, a voice you are authorized to use, a local audio player, and a recorder for voice input.

Guide: [extensions/speak](extensions/speak/README.md). Design: [ADR-0002](docs/adr/0002-manual-speech-egress-boundary.md) through [ADR-0008](docs/adr/0008-hold-space-to-talk.md) and the OpenSpec changes `add-manual-speak-extension` and `add-speak-voice-input`.

### Models and providers

#### OpenAI Codex Fast

Adds an `openai-codex-fast` provider that delegates to Pi's built-in `openai-codex` with `serviceTier: "priority"`. Pick `openai-codex-fast/<model>` to use it; ordinary `openai-codex/<model>` selections stay on the default tier. It reuses your existing `openai-codex` login and keeps stored messages in the built-in Codex format. At the pinned revision it requires Pi `>=0.99.1 <0.100.0`; the pinned revision predates upstream's Pi 1.1.0 support, so check the upstream project for newer releases.

A fork of [2h2d-co/pi-openai-codex-fast](https://github.com/2h2d-co/pi-openai-codex-fast). Guide: [extensions/pi-openai-codex-fast](extensions/pi-openai-codex-fast/README.md).

#### OpenCode Bridge

An opt-in provider that runs an OpenCode runtime the bridge owns, while Pi keeps executing tools. Models whose name contains "free" appear automatically; `/opencode-settings` lets you enable others, with a confirmation before any paid or unknown-price model. Credentials are read into memory and passed only to the private child process, and OpenCode plugins are never loaded. It needs an `opencode` executable on your PATH. It is qualified against Pi 1.0.4 and OpenCode 1.18.29, and only one model has passed a live smoke test, so treat other models as discovered but not proven.

Guide: [extensions/pi-opencode-bridge](extensions/pi-opencode-bridge/README.md).

#### Subscription Usage

Shows the active account's subscription quota in one consistent view for OpenAI (ChatGPT) plan limits, OpenAI Codex, OpenCode Go, Grok and Kimi Coding. It never rewrites model requests.

A fork of [specode/pi-subscription-usage](https://github.com/specode/pi-subscription-usage). Guide: [extensions/pi-subscription-usage](extensions/pi-subscription-usage/README.md).

#### Subagent Profiles

`/subagents-show-profile` with no name shows every profile saved in `~/.pi/agent/profiles/pi-subagents/`; `/subagents-show-profile <name>` shows one. Each profile lists its default model, whether subagents start asynchronously, and every agent's model, thinking level and fast flag. The command only reads those files and never changes them, so it is a safe way to check what a profile sets. Add `--load` (or `-l`) with a name to apply that profile to the current conversation only: while it is loaded, every `subagent` call for a single agent uses that profile's model, thinking level and fast flag for that agent, unless the call sets its own. Nothing is written to any settings file, and the choice is saved in the conversation, so it returns when you resume that conversation but never affects others. Scripted workflows are not changed by it.

Source: [extensions/subagent-profiles](extensions/subagent-profiles). It ships in the published npm package.

#### Compaction Model

Writes every compaction summary with the first working model in the priority list in `~/.pi/agent/compaction-model.json` — for example Sonnet 5.5, then Haiku 5.5, summarizing an Opus session — each with its own thinking level, while the chat keeps its own model and thinking level. `"thinkingLevel": "auto"` lets the Jev decision model choose `low`, `medium`, or `high`. A model that is unavailable, too small for the material, or whose request fails is skipped with a warning and the next is tried; when the config is invalid or every model fails, Pi's default compaction runs. Load it as the last entry of `settings.json` `extensions`; Claude bridge sessions need the bridge from the `extensions/pi-claude-bridge` submodule, and `openai-codex` sessions are left to `@tian.zuo/pi-compact`.

Guide: [extensions/compaction-model](extensions/compaction-model/README.md). Design: OpenSpec change `add-compaction-model`.

## Getting the code

Five extensions are submodules, so clone with them:

```bash
git clone --recurse-submodules https://github.com/ZenStudioLab/pi-toolset.git
```

If you already cloned without them, run `git submodule update --init --recursive` from the repository root. Initializing a submodule only downloads its files. It does not load anything or change your Pi settings.

## Loading an extension

Only Whimsical Activity and Subagent Profiles ship in the npm package. Every other extension is loaded from a checkout. For a one-off trial, pass its entry file:

```bash
pi -e "$PWD/extensions/session-title/index.ts"
```

To load it every time, add the same absolute path to the `"extensions"` list in `~/.pi/agent/settings.json`. Load each extension once, and avoid combining a local path with a package copy of the same extension. Each submodule's own README covers its setup, such as provider keys for Speak or the `opencode` tool for the bridge.

## Installation

**Version 0.1.2 adds stock Pi support; no host patch is needed.** Use Node >=22.19.0 and an installed Pi in an interactive terminal. Stock **0.99.2** is qualified for native rendering; see the [qualification notes](#qualification-and-development) for exact coverage.

Use Pi's package manager, not `npm install -g`:

```bash
pi install npm:@zenstudiolab/pi-toolset
pi list
```

Restart Pi without the local `-e` entry or `--no-extensions`. Installation is personal/global by default; add `--local` from the target project for a project-only declaration. Pi loads project packages after project trust is granted.

To update an unversioned installation or remove it:

```bash
pi update npm:@zenstudiolab/pi-toolset
pi remove npm:@zenstudiolab/pi-toolset
```

For an existing pinned install, remove its exact source, for example `pi remove npm:@zenstudiolab/pi-toolset@0.1.1`. Add `--local` when removing a project-local declaration. Restart after removal. Updating a package does not apply or update a host patch.

**Use only one copy:** local paths and npm packages are different sources. Remove old local/GitHub/npm declarations shown by `pi list` before switching installation methods. Do not combine a registered npm copy and an explicit local entry. Other extensions that write the same working-message/indicator setters can also interfere; stock Pi offers no exclusive ownership or previous-value getter. Cleanup restores defaults only for controls Whimsical changed, not another extension's prior values.

### Try a local checkout instead

From the cloned toolset root, in an interactive terminal:

```bash
pi --no-extensions -e "$PWD/extensions/whimsical-activity/index.ts"
```

This local-entry command was checked on stock **0.99.2**. It needs no host checkout, patch, build, or toolset dependency installation. `--no-extensions` disables other discovered/configured extensions, but the explicit `-e` still loads. The trial does not register a package in settings; your usual Pi model/auth configuration still applies. Omit the entry on the next launch to stop loading it.

Stock mode shows one bundled word per agent loop with Pi's native spinner. It adds no timers or settings and changes no prompts, tools, or provider requests. See the [feature comparison and invocation flags](extensions/whimsical-activity/README.md).

### Optional advanced host

For native saved settings, animation presets/colors, timed word rotation, width reservation, synchronous wait arbitration, and observed metadata, follow the [advanced host guide](extensions/whimsical-activity/host-patch/README.md). The guide documents exact patched 0.99.2 and 1.1.0 bases and their verification limits. If the advanced registration API exists, it is authoritative even when it declines registration; stock never becomes a competing fallback.

### Troubleshooting

- **No decoration on npm 0.1.0 or 0.1.1 with stock Pi:** upgrade to 0.1.2 or later using the instructions above. Those older versions require the optional advanced host; reinstalling them cannot add stock support.
- **No indicator:** use an interactive TTY (both stdin and stdout), check `--no-whimsical-activity`, and use one entry. Print, JSON, RPC, no-UI, and redirected sessions are silent no-ops.
- **Working API warning:** update Pi to a qualified stock release. Only hosts missing required public setters are warned; an absent advanced API alone is normal.
- **Flicker, unexpected resets, or competing registration:** disable other working-message extensions and remove duplicate installations. On advanced hosts also check **Activity indicator → Enabled**.

## Qualification and development

Tested with Node **22.19.0**:

- Stock **0.99.2**: real released loader, agent lifecycle with an offline controlled provider, InteractiveMode/native editor and status rendering, cancellation/restoration, native prompts/retry/compaction, narrow widths, and packed-entry loading outside this repository. An isolated real CLI terminal startup/quit also checked the local trial command.
- Published **0.87.1** development packages: actual loader/runner integration plus focused unit tests. This is not a full interactive rendering qualification of 0.87.1.
- Advanced **0.99.2**, base `005af57d88ee23b33778f343a9595b32e67ff788` plus supplied patch: focused native lifecycle/render/preference regressions.

Advanced **1.1.0**, base `abe508e1b89912adde45528136c3221eb69acdd7` plus supplied patch, was checked separately with Node 24.3.0: the host quality check passed, along with 2,918 coding-agent tests (50 skipped) and 351 toolset tests. See the [advanced qualification notes](extensions/whimsical-activity/host-patch/README.md#qualification) for broader-suite failures and manual-verification limits.

Peer ranges follow Pi's host-provided-package convention; they are not a claim that every Pi version is tested. No live provider calls are needed for these checks. Stock uses normal Pi layout and can omit/truncate words at narrow widths; it does not reserve the advanced fixed slot.

**Developer-only requirement:** root typechecking imports actual advanced source types. Prepare `host/pi` using the [advanced guide](extensions/whimsical-activity/host-patch/README.md), then run from this repository root:

```bash
npm ci --ignore-scripts
npm run check
```

Development dependencies stay pinned to 0.87.1. Neither the development tests nor `host/pi` are required for ordinary package loading, and neither is published. The explicit released-host render harness can be rerun from the root with an existing read-only 0.99.2 installation (no dependency install needed):

```bash
# PI_RELEASE_DIR must be the installed @earendil-works/pi-coding-agent directory.
CAPTURE_ROOT=$(mktemp -d)
node --experimental-strip-types test/whimsical-activity/released-stock-render.mjs \
  "$PI_RELEASE_DIR" extensions/whimsical-activity/index.ts "$CAPTURE_ROOT/render"
```

It writes ANSI/native render captures under that fresh directory and isolates its config. The harness checks regular terminal mode; it is not a claim of every terminal emulator or fullscreen layout being qualified.

## License

Original contributions are MIT licensed. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for upstream Pi attribution and redistribution requirements. Each submodule carries its own MIT license and notices, including the three forks above, which keep their upstream authors' copyright.
