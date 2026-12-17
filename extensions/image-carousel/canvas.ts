import { sliceByColumn, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

/** A Kitty image to draw with its top-left cell at (row, col) of a block. */
export interface Placement {
  row: number;
  col: number;
  /** Rows the image covers. */
  rows: number;
  /** The Kitty sequence, sent with C=1 so the cursor does not move. */
  sequence: string;
}

/** A rectangle of text lines, each exactly `width` cells wide, plus the images drawn over it. */
export interface Block {
  width: number;
  lines: string[];
  placements: Placement[];
}

/** Cuts or pads a styled line to exactly `width` cells. */
export function fit(line: string, width: number): string {
  if (width <= 0) return "";
  const cut = visibleWidth(line) > width ? truncateToWidth(line, width, "") : line;
  return cut + " ".repeat(Math.max(0, width - visibleWidth(cut)));
}

export function textBlock(width: number, lines: string[], height = lines.length): Block {
  const out: string[] = [];
  for (let i = 0; i < height; i++) out.push(fit(lines[i] ?? "", width));
  return { width, lines: out, placements: [] };
}

/** Places blocks side by side, top-aligned; shorter blocks are padded with blank rows. */
export function hjoin(blocks: Block[]): Block {
  const height = Math.max(0, ...blocks.map((b) => b.lines.length));
  const lines: string[] = Array.from({ length: height }, () => "");
  const placements: Placement[] = [];
  let col = 0;
  for (const b of blocks) {
    for (let r = 0; r < height; r++) lines[r] += b.lines[r] ?? " ".repeat(b.width);
    for (const p of b.placements) placements.push({ ...p, col: p.col + col });
    col += b.width;
  }
  return { width: col, lines, placements };
}

/** Stacks blocks top to bottom; narrower blocks are padded on the right. */
export function vjoin(blocks: Block[]): Block {
  const width = Math.max(0, ...blocks.map((b) => b.width));
  const lines: string[] = [];
  const placements: Placement[] = [];
  for (const b of blocks) {
    for (const p of b.placements) placements.push({ ...p, row: p.row + lines.length });
    for (const l of b.lines) lines.push(b.width < width ? l + " ".repeat(width - b.width) : l);
  }
  return { width, lines, placements };
}

/**
 * The block's lines with every image sequence written into them.
 *
 * Pi's renderer tracks (and later deletes) only the first Kitty image on each line, so two
 * images on one line would leave a stale copy on screen after the next change. Each image
 * therefore gets its own line: the first free line among the rows it covers. When that line is
 * below the image's top, the sequence is wrapped in cursor-up/cursor-down moves so the image
 * still starts at its own top row. The sequence goes at the image's column, between the text
 * before and after it; with C=1 the text after it continues from the same column. An image
 * with no free line left is skipped rather than drawn in the wrong place.
 */
export function finalize(block: Block): string[] {
  const lines = [...block.lines];
  const carriers = new Set<number>();
  const ordered = [...block.placements].sort((a, b) => a.row - b.row || a.col - b.col);
  for (const p of ordered) {
    for (let up = 0; up < p.rows; up++) {
      const at = p.row + up;
      if (at >= lines.length) break;
      if (carriers.has(at)) continue;
      carriers.add(at);
      const line = lines[at]!;
      const before = sliceByColumn(line, 0, p.col, true);
      const after = sliceByColumn(line, p.col, Math.max(0, block.width - p.col), true);
      const draw = up ? `\x1b[${up}A${p.sequence}\x1b[${up}B` : p.sequence;
      lines[at] = `${before}${draw}${after}`;
      break;
    }
  }
  return lines;
}
