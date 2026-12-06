import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { removeStatus, statusDir, statusPath, writeStatus } from "../../extensions/session-status/status-file.ts";

const sample = { agent: "pi", id: "abc/123", cwd: "/work", status: "working", pid: 1, updated_at: "2026-11-25T00:00:00.000Z" } as const;

test("the directory sits under the user's runtime dir, with a private /tmp fallback", () => {
  assert.equal(statusDir({ XDG_RUNTIME_DIR: "/run/user/1000" }), "/run/user/1000/agent-sessions");
  assert.match(statusDir({}), /^\/tmp\/agent-sessions-.+\/agent-sessions$/);
});

test("a status is written whole, replaced in place, and removed on shutdown", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "status-"));
  try {
    writeStatus(sample, dir);
    writeStatus({ ...sample, status: "idle" }, dir);
    const file = statusPath("pi", "abc/123", dir);
    assert.equal(path.dirname(file), dir);
    assert.equal(JSON.parse(readFileSync(file, "utf8")).status, "idle");
    assert.deepEqual(readdirSync(dir), [path.basename(file)]); // no leftover temp file
    removeStatus("pi", "abc/123", dir);
    removeStatus("pi", "abc/123", dir); // already gone is fine
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
