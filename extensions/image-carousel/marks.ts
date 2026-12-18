import type { MarkLookup } from "./query.ts";

export const MAX_STARS = 5;

/** The marks of a carousel as the answer lists them: only marked images appear. */
export interface MarkSummary {
  picked: string[];
  rejected: string[];
  selected: string[];
  /** Star rating (1-5) by path; unrated images are left out. */
  stars: Record<string, number>;
}

/** How many images carry each mark. */
export interface MarkCounts {
  picked: number;
  rejected: number;
  selected: number;
  starred: number;
}

/** What the user marked in one carousel: picked or rejected (never both), 0-5 stars and selection. */
export class Marks implements MarkLookup {
  private readonly pickedPaths = new Set<string>();
  private readonly rejectedPaths = new Set<string>();
  private readonly selectedPaths = new Set<string>();
  private readonly starsByPath = new Map<string, number>();

  isPicked(path: string): boolean {
    return this.pickedPaths.has(path);
  }

  isRejected(path: string): boolean {
    return this.rejectedPaths.has(path);
  }

  isSelected(path: string): boolean {
    return this.selectedPaths.has(path);
  }

  stars(path: string): number {
    return this.starsByPath.get(path) ?? 0;
  }

  /** Toggles picked; picking an image takes its rejection away. */
  togglePicked(path: string): void {
    if (!this.pickedPaths.delete(path)) {
      this.pickedPaths.add(path);
      this.rejectedPaths.delete(path);
    }
  }

  /** Toggles rejected; rejecting an image takes its pick away. */
  toggleRejected(path: string): void {
    if (!this.rejectedPaths.delete(path)) {
      this.rejectedPaths.add(path);
      this.pickedPaths.delete(path);
    }
  }

  toggleSelected(path: string): void {
    if (!this.selectedPaths.delete(path)) this.selectedPaths.add(path);
  }

  /** Sets the rating to 1-5 stars; 0 clears it. */
  setStars(path: string, value: number): void {
    const stars = Math.min(MAX_STARS, Math.max(0, Math.floor(value)));
    if (stars) this.starsByPath.set(path, stars);
    else this.starsByPath.delete(path);
  }

  counts(): MarkCounts {
    return { picked: this.pickedPaths.size, rejected: this.rejectedPaths.size, selected: this.selectedPaths.size, starred: this.starsByPath.size };
  }

  /** The marks as lists in the order of `order` (the images as opened); unmarked images are left out. */
  summary(order: string[]): MarkSummary {
    const stars: Record<string, number> = {};
    for (const path of order) if (this.starsByPath.has(path)) stars[path] = this.starsByPath.get(path)!;
    return {
      picked: order.filter((p) => this.pickedPaths.has(p)),
      rejected: order.filter((p) => this.rejectedPaths.has(p)),
      selected: order.filter((p) => this.selectedPaths.has(p)),
      stars,
    };
  }
}

/** True when the summary has no mark at all. */
export function isSummaryEmpty(summary: MarkSummary): boolean {
  return !summary.picked.length && !summary.rejected.length && !summary.selected.length && !Object.keys(summary.stars).length;
}

/** A short plain-text badge for one image's marks, e.g. `✓ ★4`; empty when it has none. */
export function markBadge(marks: MarkLookup, path: string): string {
  const stars = marks.stars(path);
  return [marks.isPicked(path) ? "✓" : "", marks.isRejected(path) ? "✗" : "", stars ? `★${stars}` : "", marks.isSelected(path) ? "◆" : ""].filter(Boolean).join(" ");
}

/** The totals for the header, e.g. `✓2 ✗1 ★3 ◆1`; empty when nothing is marked. */
export function markTotals(counts: MarkCounts): string {
  return [counts.picked ? `✓${counts.picked}` : "", counts.rejected ? `✗${counts.rejected}` : "", counts.starred ? `★${counts.starred}` : "", counts.selected ? `◆${counts.selected}` : ""].filter(Boolean).join(" ");
}

/** The key actions that change marks. */
export type MarkAction = { type: "pick" } | { type: "reject" } | { type: "stars"; value: number } | { type: "select" };

/** Applies a mark action to the image at `path`. */
export function changeMarks(marks: Marks, action: MarkAction, path: string): void {
  switch (action.type) {
    case "pick":
      return marks.togglePicked(path);
    case "reject":
      return marks.toggleRejected(path);
    case "stars":
      return marks.setStars(path, action.value);
    case "select":
      return marks.toggleSelected(path);
  }
}
