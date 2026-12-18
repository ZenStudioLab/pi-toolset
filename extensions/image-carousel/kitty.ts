import { allocateImageId, deleteKittyImage, encodeKitty } from "@earendil-works/pi-tui";
import type { Rect } from "./rects.ts";

/**
 * One Kitty sequence that transmits `base64` under `imageId` and places the part `rect` of it
 * (pixels) in `columns` × `rows` cells, with the cursor left where it was.
 *
 * Pi's renderer deletes every image id found in a line it redraws (`a=d,d=I`, which also frees
 * the image data), so a line must carry its own data: a later placement-only command would find
 * the data gone. The first header holds `i=` and `r=`, the keys Pi reads to track and reserve
 * the picture. The source rectangle keys go into that same first header.
 */
export function sourcePlacement(base64: string, placement: { imageId: number; rect: Rect; columns: number; rows: number }): string {
  const { imageId, rect, columns, rows } = placement;
  const sequence = encodeKitty(base64, { columns, rows, imageId, moveCursor: false });
  return sequence.replace(/^(\x1b_G[^;]*);/, `$1,x=${rect.x},y=${rect.y},w=${rect.w},h=${rect.h};`);
}

/** The Kitty image ids a carousel has drawn with, kept stable per picture and role so they can be deleted. */
export class ImageIds {
  private readonly ids = new Map<string, number>();
  private readonly allocate: () => number;

  constructor(allocate: () => number = allocateImageId) {
    this.allocate = allocate;
  }

  /** The id for `role` ("zoom", "left", "right") on `path`; the same each time asked. */
  idFor(role: string, path: string): number {
    const key = `${role}\0${path}`;
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.allocate();
      this.ids.set(key, id);
    }
    return id;
  }

  /** Commands that delete the images of `roles` (all roles when none are named) and free their data. */
  deleteSequence(...roles: string[]): string {
    let out = "";
    for (const [key, id] of this.ids) if (!roles.length || roles.includes(key.slice(0, key.indexOf("\0")))) out += deleteKittyImage(id);
    return out;
  }
}
