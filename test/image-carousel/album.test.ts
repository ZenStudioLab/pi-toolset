import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { resetCapabilitiesCache, setCapabilities, Text, visibleWidth } from "@earendil-works/pi-tui";
import imageCarousel from "../../extensions/image-carousel/index.ts";
import { ALBUM_FORM, ALBUM_LIMIT, albumDetails, AlbumView, MODES, renderAlbumResult, type AlbumForm } from "../../extensions/image-carousel/album.ts";
import { imageHeaders, plainTheme as theme, png, withoutImages } from "./helpers.ts";

const COUNT = 30;
const FORMS: AlbumForm[] = ["band", "column"];

let folder = "";
let configHome = "";
let paths: string[] = [];
const savedConfigHome = process.env.XDG_CONFIG_HOME;

before(() => {
  setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  folder = mkdtempSync(join(tmpdir(), "carousel-album-"));
  configHome = join(folder, "config");
  process.env.XDG_CONFIG_HOME = configHome;
  paths = Array.from({ length: COUNT }, (_, i) => {
    const path = join(folder, `${i < COUNT - 1 ? "shot" : "skip"}-${String(i + 1).padStart(2, "0")}.png`);
    writeFileSync(path, png(32 + (i % 3) * 8, 16));
    return path;
  });
});

after(() => {
  resetCapabilitiesCache();
  if (savedConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
  else process.env.XDG_CONFIG_HOME = savedConfigHome;
  rmSync(folder, { recursive: true, force: true });
});

test("an album holds at most 12 images and counts the rest", () => {
  const album = albumDetails(paths, new Map([[paths[0]!, "first"], [paths[20]!, "never drawn"]]));
  assert.equal(ALBUM_LIMIT, 12);
  assert.deepEqual(album.paths, paths.slice(0, 12));
  assert.equal(album.more, COUNT - 12);
  assert.deepEqual(album.captions, { [paths[0]!]: "first" });
  assert.equal(albumDetails(paths.slice(0, 5), new Map()).more, 0);
});

for (const form of FORMS) {
  for (const width of [60, 80, 160]) {
    test(`the ${form} album at ${width} columns fits the width, draws every thumbnail once on its own line and says "18 more"`, () => {
      const lines = new AlbumView(albumDetails(paths, new Map([[paths[1]!, "second caption"]])), theme, form).render(width);
      let headers = 0;
      lines.forEach((line, row) => {
        assert.ok(visibleWidth(withoutImages(line)) <= width, `line ${row} is wider than ${width}`);
        assert.ok(imageHeaders(line) <= 1, `line ${row} has ${imageHeaders(line)} images`);
        headers += imageHeaders(line);
      });
      assert.equal(headers, 12, "one image for each of the 12 thumbnails");
      assert.equal(withoutImages(lines.at(-1)!).trim(), "18 more");
      const text = lines.map(withoutImages).join("\n");
      assert.match(text, /1 shot-01\.png/);
      assert.match(text, /12 shot-12\.png/);
      assert.match(text, /2 second caption/);
      assert.ok(!text.includes("shot-13"), "the 13th image is not drawn");
    });
  }
}

test("the band form puts three thumbnails side by side, each with its label, and falls back to a column when too narrow", () => {
  const album = albumDetails(paths, new Map());
  const band = new AlbumView(album, theme, "band").render(120);
  const labelRows = band.map(withoutImages).filter((line) => /1 shot-01\.png/.test(line));
  assert.equal(labelRows.length, 1);
  assert.match(labelRows[0]!, /1 shot-01\.png.*2 shot-02\.png.*3 shot-03\.png/);
  const column = new AlbumView(album, theme, "column").render(120);
  assert.ok(band.length < column.length, "three to a row is shorter than one to a row");
  const narrow = new AlbumView(album, theme, "band").render(30).map(withoutImages);
  assert.ok(!narrow.some((line) => /1 shot-01\.png.*2 shot-02\.png/.test(line)), "thumbnails would be too small for three to a row");
});

test("the column form puts one thumbnail per row with its name beside it", () => {
  const lines = new AlbumView(albumDetails(paths.slice(0, 3), new Map([[paths[0]!, "caption"]])), theme, "column").render(80).map(withoutImages);
  assert.ok(lines.some((line) => /\s1 caption/.test(line)));
  assert.ok(lines.some((line) => /\sshot-01\.png/.test(line)), "a caption is followed by the file name");
  assert.ok(lines.some((line) => /\s2 shot-02\.png/.test(line)));
  assert.ok(!lines.some((line) => /more/.test(line)), "no 'more' line when everything is drawn");
});

test("the form the tool draws is one of the two forms", () => {
  assert.ok(FORMS.includes(ALBUM_FORM));
});

test("without Kitty graphics the album is one line per image", () => {
  setCapabilities({ images: null, trueColor: true, hyperlinks: false });
  try {
    const lines = new AlbumView(albumDetails(paths, new Map()), theme).render(80);
    assert.equal(lines.length, 12 + 1);
    assert.ok(lines.every((line) => imageHeaders(line) === 0));
    assert.match(lines[0]!, /1 shot-01\.png/);
  } finally {
    setCapabilities({ images: "kitty", trueColor: true, hyperlinks: false });
  }
});

test("the result renderer draws an album from the details, reuses it, and shows the text of any other result", () => {
  const details = { album: albumDetails(paths, new Map()) };
  const first = renderAlbumResult({ content: [{ type: "text", text: "x" }], details }, theme, undefined);
  assert.ok(first instanceof AlbumView);
  assert.equal(renderAlbumResult({ content: [], details }, theme, first), first);
  const other = renderAlbumResult({ content: [{ type: "text", text: "No png, jpg, gif or webp images found." }], details: {} }, theme, first);
  assert.ok(other instanceof Text);
  assert.match(other.render(80).join("\n"), /No png, jpg, gif or webp images found\./);
});

test("album mode returns at once with the paths and the details the renderer draws, under the view rules", async () => {
  const tool = registeredTool();
  let opened = false;
  const ctx = { mode: "tui", cwd: folder, ui: { custom: () => ((opened = true), new Promise(() => {})) } };
  const result = await withTimeout(tool.execute("call-1", { folder, mode: "album", query: "-skip" }, undefined, undefined, ctx), 1000);
  assert.equal(opened, false, "no carousel was opened");
  const text = result.content[0]!.text;
  assert.match(text, /album of 29 images/);
  assert.match(text, /17 more not drawn/);
  assert.ok(!text.includes("skip-30"), "the agent's query hid the skip image");
  assert.ok(text.includes(paths[28]!), "the list holds every shown path");
  assert.equal(result.details.album.paths.length, 12);
  assert.equal(result.details.album.more, 17);
  assert.equal(result.details.hidden, 1);
});

test("outside an interactive session album mode returns the paths and says display is not available", async () => {
  const tool = registeredTool();
  const result = await tool.execute("call-2", { folder, mode: "album" }, undefined, undefined, { mode: "print", cwd: folder, ui: {} });
  assert.match(result.content[0]!.text, /^Interactive display is not available here\. 30 images:/);
  assert.equal(result.details.album, undefined);
});

test("the README documents the same mode values as the tool's parameter schema", () => {
  const schemaValues = (registeredTool().parameters.properties.mode.anyOf as { const: string }[]).map((m) => m.const);
  assert.deepEqual(schemaValues, [...MODES]);
  assert.deepEqual(schemaValues, ["interactive", "album"]);
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  const section = readme.slice(readme.indexOf("#### Image Carousel"), readme.indexOf("#### Session Delete"));
  const paragraph = /\*\*Album mode\.\*\*[^\n]*/.exec(section)?.[0];
  assert.ok(paragraph, "the README has an Album mode paragraph");
  const documented = [...paragraph.matchAll(/`"([a-z]+)"`/g)].map((m) => m[1]);
  assert.deepEqual(documented, schemaValues);
  assert.match(paragraph, /`mode: "album"`/);
  assert.match(section, /\*\*Live folders\.\*\*[^\n]*2 seconds[^\n]*300 ms/);
});

interface RegisteredTool {
  parameters: { properties: Record<string, { anyOf: unknown[] }> };
  execute: (id: string, params: Record<string, unknown>, signal: undefined, onUpdate: undefined, ctx: unknown) => Promise<{ content: { text: string }[]; details: { album: { paths: string[]; more: number }; hidden: number } }>;
}

function registeredTool(): RegisteredTool {
  let tool: RegisteredTool | undefined;
  imageCarousel({ registerTool: (t: RegisteredTool) => (tool = t) } as never);
  return tool!;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`still running after ${ms} ms`)), ms).unref())]);
}
