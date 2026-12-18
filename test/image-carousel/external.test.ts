import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { clipboardSequence, openerCommand, openInViewer, type Spawner } from "../../extensions/image-carousel/external.ts";
import { Lens } from "../../extensions/image-carousel/lens.ts";
import { runLensAction, type LensHost } from "../../extensions/image-carousel/lensactions.ts";

/** A spawner that records how it was called and gives back a child that can fail or exit. */
function fakeSpawner(): { spawner: Spawner; calls: { command: string; args: string[]; options: Record<string, unknown> }[]; child: EventEmitter & { unrefs: number; unref(): void } } {
  const calls: { command: string; args: string[]; options: Record<string, unknown> }[] = [];
  const child = Object.assign(new EventEmitter(), {
    unrefs: 0,
    unref() {
      this.unrefs++;
    },
  });
  const spawner: Spawner = (command, args, options) => {
    calls.push({ command, args, options: { ...options } });
    return child as never;
  };
  return { spawner, calls, child };
}

test("the opener is one program and an argument list that holds the path as a single argument", () => {
  const path = "/tmp/shots/my image; rm -rf $HOME.png";
  assert.deepEqual(openerCommand("linux", path), { command: "xdg-open", args: [path] });
  assert.deepEqual(openerCommand("darwin", path), { command: "open", args: [path] });
  assert.deepEqual(openerCommand("win32", path), { command: "cmd", args: ["/c", "start", "", path] });
});

test("the viewer starts detached with ignored output, no shell, and the carousel does not wait for it", () => {
  const { spawner, calls, child } = fakeSpawner();
  const failures: string[] = [];
  openInViewer("/tmp/a b.png", (reason) => failures.push(reason), "linux", spawner);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.command, "xdg-open");
  assert.deepEqual(calls[0]!.args, ["/tmp/a b.png"]);
  assert.equal(calls[0]!.options.detached, true);
  assert.equal(calls[0]!.options.stdio, "ignore");
  assert.ok(!calls[0]!.options.shell, "no shell");
  assert.equal(child.unrefs, 1);
  assert.deepEqual(failures, []);
});

test("a viewer that can't start or exits with an error becomes a one-line reason; a clean exit says nothing", () => {
  const { spawner, child } = fakeSpawner();
  const failures: string[] = [];
  openInViewer("/tmp/a.png", (reason) => failures.push(reason), "linux", spawner);
  child.emit("exit", 0);
  assert.deepEqual(failures, []);
  child.emit("error", new Error("spawn xdg-open ENOENT"));
  child.emit("exit", 3);
  assert.deepEqual(failures, ["Can't open /tmp/a.png: spawn xdg-open ENOENT", "Can't open /tmp/a.png: xdg-open exited with code 3"]);
});

test("a spawner that throws is reported, not raised", () => {
  const failures: string[] = [];
  openInViewer("/tmp/a.png", (reason) => failures.push(reason), "linux", () => {
    throw new Error("EACCES");
  });
  assert.deepEqual(failures, ["Can't open /tmp/a.png: EACCES"]);
});

test("the clipboard sequence is OSC 52 with the path in base64, ended by BEL", () => {
  assert.equal(clipboardSequence("/tmp/shots/a.png"), "\x1b]52;c;L3RtcC9zaG90cy9hLnBuZw==\x07");
  assert.equal(Buffer.from(/;c;(.*)\x07/.exec(clipboardSequence("/tmp/ü 画像.png"))![1]!, "base64").toString("utf8"), "/tmp/ü 画像.png");
});

function host(over: Partial<LensHost> = {}): { host: LensHost; notices: string[]; written: string[] } {
  const notices: string[] = [];
  const written: string[] = [];
  return { notices, written, host: { lens: new Lens(), kitty: true, write: (data) => written.push(data), notify: (text) => notices.push(text), paths: () => ["/tmp/shots/a.png", "/tmp/shots/b.png"], index: () => 0, ...over } };
}

test("y writes the absolute path as OSC 52 through the terminal writer and confirms it in a notice", () => {
  const h = host();
  runLensAction(h.host, { type: "copy" });
  assert.deepEqual(h.written, [clipboardSequence("/tmp/shots/a.png")]);
  assert.equal(h.notices.length, 1);
  assert.match(h.notices[0]!, /^Copied path: \/tmp\/shots\/a\.png/);
});

test("y without a terminal writer, or with a writer that throws, shows a notice with the path", () => {
  const none = host({ write: undefined });
  runLensAction(none.host, { type: "copy" });
  assert.match(none.notices[0]!, /^Can't copy: .*\/tmp\/shots\/a\.png$/);
  const broken = host({
    write: () => {
      throw new Error("closed");
    },
  });
  runLensAction(broken.host, { type: "copy" });
  assert.deepEqual(broken.notices, ["Can't copy: closed. Path: /tmp/shots/a.png"]);
});

test("o starts the system viewer for the selected image with the path as one argument, and reports a failure in a notice", () => {
  const { spawner, calls, child } = fakeSpawner();
  const h = host({ index: () => 1, spawner });
  runLensAction(h.host, { type: "open" });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]!.args, ["/tmp/shots/b.png"]);
  assert.equal(calls[0]!.options.detached, true);
  child.emit("error", new Error("no viewer"));
  assert.deepEqual(h.notices, ["Can't open /tmp/shots/b.png: no viewer"]);
});

test("z and w say what they need when the terminal has no Kitty graphics, and swipe needs two images", () => {
  const plain = host({ kitty: false });
  runLensAction(plain.host, { type: "zoom" });
  runLensAction(plain.host, { type: "swipe" });
  assert.deepEqual(plain.notices, ["Zoom needs a terminal with the Kitty graphics protocol", "Swipe needs a terminal with the Kitty graphics protocol"]);
  assert.equal(plain.host.lens.zoomed(), false);
  assert.equal(plain.host.lens.swiping(), false);
  const single = host({ paths: () => ["/tmp/shots/a.png"] });
  runLensAction(single.host, { type: "swipe" });
  assert.deepEqual(single.notices, ["Swipe needs two images"]);
});
