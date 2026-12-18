import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";

/** A program and its arguments, one argument per list entry: nothing here goes through a shell. */
export interface OpenerCommand {
  command: string;
  args: string[];
}

/** The system's way to open a file in its default viewer. */
export function openerCommand(platform: NodeJS.Platform, path: string): OpenerCommand {
  if (platform === "darwin") return { command: "open", args: [path] };
  if (platform === "win32") return { command: "cmd", args: ["/c", "start", "", path] };
  return { command: "xdg-open", args: [path] };
}

/** The part of `child_process.spawn` the opener uses, so tests can stand in for it. */
export type Spawner = (command: string, args: string[], options: SpawnOptions) => Pick<ChildProcess, "on" | "unref">;

const realSpawn: Spawner = (command, args, options) => spawn(command, args, options);

/**
 * Starts the system viewer for `path`, detached from the carousel's terminal and without
 * waiting for it. `onFailure` gets a one-line reason when the viewer can't start or exits with an error.
 */
export function openInViewer(path: string, onFailure: (reason: string) => void, platform: NodeJS.Platform = process.platform, spawner: Spawner = realSpawn): void {
  const { command, args } = openerCommand(platform, path);
  try {
    const child = spawner(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", (error) => onFailure(`Can't open ${path}: ${error.message}`));
    child.on("exit", (code) => {
      if (code) onFailure(`Can't open ${path}: ${command} exited with code ${code}`);
    });
    child.unref();
  } catch (error) {
    onFailure(`Can't open ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The terminal clipboard sequence (OSC 52) that sets the clipboard to `text`. */
export function clipboardSequence(text: string): string {
  return `\x1b]52;c;${Buffer.from(text, "utf8").toString("base64")}\x07`;
}
