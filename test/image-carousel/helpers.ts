import { deflateSync } from "node:zlib";

/** Plain text instead of colors, so tests can match what is drawn. */
export const plainTheme = { fg: (_color: string, text: string) => text } as never;

/**
 * The line without Kitty APC sequences (`ESC _ G ... ESC \`) and the cursor-up/down moves that
 * wrap them; none takes a cell, but `visibleWidth` does not know the cursor moves.
 */
export function withoutImages(line: string): string {
  return line.replace(/\x1b_G[^\x1b]*\x1b\\/g, "").replace(/\x1b\[\d*[AB]/g, "");
}

/** Kitty image headers on a line; continuation chunks (`ESC _ G m=`) are not images. */
export function imageHeaders(line: string): number {
  return (line.match(/\x1b_G(?!m=)/g) ?? []).length;
}

/** A valid width × height RGB PNG filled with one color. */
export function png(width: number, height: number): Buffer {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x80)]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
