import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export type SessionState = "working" | "idle" | "waiting-for-you" | "ended";

export interface SessionStatus {
  agent: string;
  id: string;
  name?: string;
  cwd: string;
  status: SessionState;
  pid: number;
  updated_at: string;
  herdr_pane?: string;
}

/** Shared by every agent on this machine; wiped on reboot. */
export function statusDir(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_RUNTIME_DIR?.trim() || `/tmp/agent-sessions-${process.getuid?.() ?? "user"}`;
  return path.join(base, "agent-sessions");
}

function safeFileName(agent: string, id: string): string {
  return `${agent}-${id}`.replace(/[^A-Za-z0-9._-]/g, "_") + ".json";
}

export function statusPath(agent: string, id: string, dir = statusDir()): string {
  return path.join(dir, safeFileName(agent, id));
}

/** Write to a temporary file and rename it over the real one, so readers never see half a file. */
export function writeStatus(status: SessionStatus, dir = statusDir()): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const target = statusPath(status.agent, status.id, dir);
  const temp = `${target}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(status)}\n`, { mode: 0o600 });
  renameSync(temp, target);
}

export function removeStatus(agent: string, id: string, dir = statusDir()): void {
  rmSync(statusPath(agent, id, dir), { force: true });
}
