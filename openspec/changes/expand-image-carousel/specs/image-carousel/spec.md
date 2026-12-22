# Spec Delta

## Purpose

Lets the agent show several images to the user inside the Pi chat, lets the user look through, compare and mark them, and returns the user's answer to the agent.

## ADDED Requirements

### Requirement: Choosing the images

The `image_carousel` tool SHALL show either the files listed in `images`, in the given order, or the png, jpg, jpeg, gif and webp files directly inside `folder` (default: the working directory). Relative paths SHALL resolve against the working directory. Missing files, unsupported formats and files over 20 MB SHALL be left out. When no image remains, the tool SHALL return a message saying no images were found and SHALL NOT open the carousel.

#### Scenario: Folder listing
- **WHEN** the agent calls the tool with a folder holding `img2.png`, `img10.png`, `a.jpg` and `notes.txt`
- **THEN** the carousel shows `a.jpg`, `img2.png`, `img10.png`, before any view rule is applied

#### Scenario: Nothing to show
- **WHEN** every listed path is missing or unsupported
- **THEN** the tool returns "No png, jpg, gif or webp images found." without opening the carousel

### Requirement: Interactive and album modes

The tool SHALL accept `mode` of `interactive` (default) or `album`. Interactive mode SHALL open the carousel and return when the user closes it or when it closes by itself 5 minutes after opening, whichever comes first. A carousel that closed by itself SHALL return the marks made so far and SHALL say that the user did not close it. Album mode SHALL add still thumbnails of the images, one per row beside its name (at most 12, with a line saying how many more there are) to the transcript and SHALL return at once with the list of paths. Outside an interactive terminal session, both modes SHALL return the list of paths and say interactive display is not available.

#### Scenario: An unattended carousel closes by itself

- **WHEN** an interactive carousel has been open for 5 minutes
- **THEN** it closes, and the result keeps the marks made so far and says the user did not close it

#### Scenario: Album does not block
- **WHEN** the agent calls the tool with `mode: "album"` and 30 images
- **THEN** the transcript shows 12 thumbnails and the text "18 more", and the agent receives the result without waiting for the user

#### Scenario: Print mode
- **WHEN** the tool runs in a non-interactive session
- **THEN** it returns the paths and the sentence "Interactive display is not available here."

### Requirement: Layouts

Interactive mode SHALL offer five layouts: `spotlight` (one large image and a dot bar), `filmstrip` (a large image above a row of thumbnails), `sidebar` (a large image beside a column of thumbnails), `grid` (equal tiles, `columns` x `rows` per page) and `compare` (two images side by side). The agent SHALL choose the starting layout with `layout` (default `spotlight`) and the grid size with `columns` and `rows` (1 to 12; automatic when omitted: a near-square grid of up to 4 x 3 tiles). The user SHALL switch layouts with Tab and Shift+Tab and with `v` followed by the layout's letter: `s` spotlight, `f` filmstrip, `b` sidebar, `g` grid, and `c` compare. In the grid, `+` (or `=`) and `-` SHALL add or remove one tile per row and per column, down to 1 x 1. Grids that do not fit the screen SHALL shrink so every tile keeps at least 12 columns and 5 rows.

#### Scenario: Agent picks a grid
- **WHEN** the agent passes `layout: "grid"`, `columns: 3`, `rows: 2` for 20 images
- **THEN** the carousel shows 6 tiles per page and the header reads "page 1 / 4"

#### Scenario: User switches layout
- **WHEN** the user presses `v` then `f` in the grid layout
- **THEN** the filmstrip layout shows with the same image selected

### Requirement: Moving between images

In every layout, Left and Right (also `h` and `l`) SHALL select the previous and next image, wrapping at the ends; Home and End SHALL select the first and last. In the grid and sidebar layouts, Up and Down (also `k` and `j`) SHALL move one row or one thumbnail and stop at the ends, and in the grid PgUp and PgDn SHALL move one page. Pages and thumbnail windows SHALL follow the selection. Esc and `q` SHALL close the carousel.

#### Scenario: Grid page follows the selection
- **WHEN** the last tile of a 12-tile page is selected and the user presses Right
- **THEN** the next page shows with its first tile selected

### Requirement: Showing several images at once

On terminals that support the Kitty graphics protocol, thumbnails, tiles and both compare panes SHALL show the pictures. On other terminals they SHALL show the file names, and only the large image SHALL be drawn. Moving or switching layouts SHALL NOT leave an earlier picture on screen.

#### Scenario: Terminal without the Kitty protocol
- **WHEN** the carousel opens in the grid layout on a terminal without Kitty graphics support
- **THEN** each tile shows its image's file name and number instead of the picture

### Requirement: Header, captions and info

The header SHALL show the selected image's file name, its position (`n / total`), the layout and, in the grid, the page. The tool SHALL accept an optional `captions`, an array of strings matched to the images by position or an object keyed by path; a caption SHALL show on a line under the large image and on the bottom edge of the image's tile or thumbnail, cut to fit. Pressing `i` SHALL toggle an info line with the image's pixel size, file size and date modified.

#### Scenario: Caption shown
- **WHEN** the agent passes the caption "before, 390 px phone" for the first image
- **THEN** that caption shows under the image in spotlight and on its tile in the grid

### Requirement: Marking images

The user SHALL be able to mark the selected image: `p` toggles picked, `x` toggles rejected (picked and rejected exclude each other), `1` to `5` set a star rating and `0` clears it, and Space toggles selection. Marks SHALL show on the image's tile or thumbnail and in the header. Marks SHALL last only for that carousel.

#### Scenario: Pick and reject
- **WHEN** the user presses `p` on image 2, `x` on image 5 and then `p` on image 5
- **THEN** image 2 and image 5 are picked and no image is rejected

### Requirement: Tile actions

The tool SHALL accept an optional `actions`, a list of up to 6 objects `{ name, label }`. When actions are given, Enter SHALL open a menu of them for the selected image; choosing one SHALL close the carousel and return that action and image. Without actions, Enter SHALL open the selected tile in spotlight in the grid layout and do nothing in other layouts.

#### Scenario: Make more like this
- **WHEN** the agent passes actions `vary` and `use`, and the user selects image 3, presses Enter and chooses `vary`
- **THEN** the carousel closes and the result reports action `vary` on image 3

### Requirement: Compare and swipe

The compare layout SHALL show two images side by side at the same height: the agent's `pairs` (a list of two-path lists, moved through with Left and Right) when given, otherwise the selected image and the next one. Pressing `w` SHALL switch to swipe, which draws one image across the full width with the left part from the first image and the right part from the second; Left and Right then move the dividing line in steps of a tenth of the width, and `w` returns to side by side. Swipe SHALL be available only on Kitty-protocol terminals.

#### Scenario: Before and after pair
- **WHEN** the agent passes `pairs: [["before.png", "after.png"]]` and `layout: "compare"`
- **THEN** `before.png` shows on the left and `after.png` on the right, each with its file name above it

#### Scenario: Swipe divider
- **WHEN** the user presses `w` and then Right twice
- **THEN** the dividing line moves right by two tenths of the image width

### Requirement: Zoom and pan

In the spotlight, filmstrip and sidebar layouts, `z` SHALL cycle the large image through 1x, 2x and 4x, and while zoomed `h`, `j`, `k`, `l` and the arrow keys SHALL pan instead of changing images, without moving past the image's edges. Selecting another image SHALL reset the zoom. Zoom SHALL be available only on Kitty-protocol terminals; elsewhere `z` SHALL show a one-line notice.

#### Scenario: Reading small text
- **WHEN** the user presses `z` on a screenshot and then `l`
- **THEN** the image shows at twice the size and the visible part moves right

### Requirement: Opening and copying

`o` SHALL open the selected image in the system's default viewer, and `y` SHALL copy its absolute path to the clipboard using the terminal clipboard sequence. A failure SHALL show a one-line notice in the carousel and SHALL NOT close it.

#### Scenario: Copy path
- **WHEN** the user presses `y` on `/tmp/shots/a.png`
- **THEN** the terminal clipboard receives `/tmp/shots/a.png` and the help line confirms it

### Requirement: Live folder updates

While a carousel opened from a `folder` is shown, image files added to that folder SHALL join the list within 2 seconds when they match the current view, keeping the selected image selected. Removed files SHALL leave the list. Carousels opened from an `images` list SHALL NOT change.

#### Scenario: New screenshot appears
- **WHEN** a new png is saved into the shown folder while the grid sorted newest first is open
- **THEN** it appears as the first tile and the previously selected image stays selected

### Requirement: The answer returned to the agent

When the user closes the carousel, the tool result SHALL state the number of images shown, the last selected image, the last layout, the paths of picked, rejected and selected images, star ratings by path, the chosen action and image when an action ended it, and the view query in effect. The same data SHALL be in the result's `details` as structured fields. Images without marks SHALL NOT be listed in the marks.

#### Scenario: Result after culling
- **WHEN** the user picks two images, rates one 4 stars and closes with Esc
- **THEN** the result lists the two picked paths, the 4-star rating with its path, no rejected or selected images, and the applied view
