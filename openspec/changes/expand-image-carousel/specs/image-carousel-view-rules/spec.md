# Spec Delta

## Purpose

Decides which images the carousel shows and in what order and groups, from the user's standing preferences, the agent's choice for one call and the user's keys while looking, all written in one small query language.

## ADDED Requirements

### Requirement: Query language

A view query SHALL be a space-separated list of terms, matched without regard to case:

| Term | Meaning |
| --- | --- |
| `name:<text>` or a plain word | keep images whose file name contains the text |
| `-name:<text>` or `-<word>` | drop images whose file name contains the text |
| `after:<age or date>`, `before:<age or date>` | keep images modified after or before it; ages are `<n>m`, `<n>h`, `<n>d` back from now, dates are `YYYY-MM-DD` |
| `sort:name`, `sort:newest`, `sort:oldest`, `sort:size` | order (name order compares numbers as numbers) |
| `group:prefix`, `group:day`, `group:folder`, `group:caption`, `group:none` | sections |
| `picked`, `rejected`, `selected`, `stars>=<n>`, `stars=<n>` | keep images by their marks in this carousel |

Several keep terms SHALL all have to match. A later `sort:` or `group:` term SHALL replace an earlier one. An unknown or malformed term SHALL be ignored and reported, never stop the carousel. With no `sort:` term the order SHALL be the agent's `images` order, or name order for a folder.

#### Scenario: Combined query
- **WHEN** the query is `fix56d -debug after:2h sort:newest`
- **THEN** only images whose names contain `fix56d`, do not contain `debug` and were modified in the last two hours show, newest first

#### Scenario: Unknown term
- **WHEN** the query is `sort:newest colour:red`
- **THEN** the images sort newest first and the header notes that `colour:red` was ignored

### Requirement: Groups

`group:prefix` SHALL put images whose file names, without extension and without their last `-` or `_` separated part, are equal into one section named by that shared part. `group:day` SHALL group by the local date modified, `group:folder` by parent folder and `group:caption` by caption text (images without a caption in a section named "no caption"). Sections SHALL follow the order of their first image. The header SHALL show the selected image's section, the grid SHALL start each section on a new row under a one-line section heading, and filmstrip and sidebar thumbnails SHALL show a section marker where a section begins.

#### Scenario: Prefix groups
- **WHEN** a folder holds `fix56d-de-top.png`, `fix56d-de-bottom.png` and `fix56d-fr-top.png` and the query is `group:prefix`
- **THEN** the grid shows a `fix56d-de` section with two tiles and a `fix56d-fr` section with one tile

### Requirement: Live filtering

Pressing `/` in the carousel SHALL open a one-line query field prefilled with the user's own query, with the part already applied by preferences and the agent shown beside it, so the whole query in effect is visible; Enter SHALL apply it and Esc SHALL cancel without change. Applying a query that keeps no images SHALL leave the previous view in place and show "No images match". The selected image SHALL stay selected when it is still shown, otherwise the first image SHALL be selected.

#### Scenario: Narrowing while looking
- **WHEN** the user presses `/`, types `de` and presses Enter in a folder of 109 screenshots
- **THEN** only images whose names contain `de` show and the header counts only those

### Requirement: Preferences file

Preferences SHALL be read from `$XDG_CONFIG_HOME/pi-image-carousel/config.json`, or `~/.config/pi-image-carousel/config.json` when `XDG_CONFIG_HOME` is unset, when each carousel opens. The file SHALL hold an optional `default` view and an optional list of `folders` rules, each a glob pattern matched against the shown folder's absolute path (`~` meaning the home folder) with a view. A view SHALL hold any of `query`, `layout`, `columns` and `rows`. For an `images` list, the shown folder SHALL be the images' deepest common parent folder. Of the rules whose pattern matches, the one with the longest pattern SHALL apply, on top of `default`. A missing file SHALL mean no preferences; an unreadable or invalid file SHALL be ignored with a one-line notice in the carousel and in the tool result.

#### Scenario: Folder rule applies
- **WHEN** the file holds `default: { query: "sort:name" }` and a rule `**/.playwright-mcp` with `query: "sort:newest group:prefix"` and `layout: "grid"`, and the agent shows `/work/app/.playwright-mcp` with no view parameters
- **THEN** the carousel opens in the grid layout, newest first, grouped by prefix

#### Scenario: Broken file
- **WHEN** the preferences file is not valid JSON
- **THEN** the carousel opens with the built-in view and shows a notice that the preferences file was ignored

### Requirement: Override order

The view SHALL be built in this order, each step replacing only what it names: built-in defaults, then the preferences (default plus the best folder rule), then the agent's `query`, `layout`, `columns` and `rows` for this call, then the user's keys while looking. Filter terms from the preferences and from the agent SHALL both apply; a `sort:` or `group:` term from a later step SHALL replace an earlier one. The agent's choices SHALL apply to that call only.

#### Scenario: Agent narrows a preferred view
- **WHEN** the preferred query is `sort:newest group:prefix` and the agent passes `query: "name:de"`
- **THEN** the carousel shows only names containing `de`, newest first, grouped by prefix

### Requirement: Saving a view

Pressing `S` in the carousel SHALL offer to save the current query, layout and grid size as the rule for the shown folder (exact path) or as the default; confirming SHALL write the preferences file, keeping its other rules, and show where it was saved. The tool SHALL NOT write the preferences file in any other way, and carousels opened from an `images` list SHALL offer only the default. The album mode SHALL apply the same view rules but offers no keys.

#### Scenario: Save for this folder
- **WHEN** the user sets `sort:newest` and the grid layout, presses `S` and chooses "this folder"
- **THEN** the preferences file gains a rule for that folder with that query and layout, and its other rules are unchanged

### Requirement: Agent knows the preferences and the applied view

The tool's description SHALL include a short summary of the preferences file in effect when the session loads (its default view and folder patterns, or that there are none). The tool result SHALL state the applied view as three parts (from preferences, from the agent, from the user's keys) and the final query, and list any ignored terms.

#### Scenario: Explaining a missing image
- **WHEN** a preference filter `-debug` hides an image the agent listed
- **THEN** the result shows `-debug` under the preferences part, so the agent can tell the user why that image was not shown
