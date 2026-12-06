import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { removeStatus, writeStatus, type SessionState } from "./status-file.ts";

const AGENT = "pi";
const HEARTBEAT_MS = 30_000;

/**
 * Publishes this session's status as one JSON file under the shared agent-sessions directory so
 * other agents on this machine (for example Claude Desktop) can see whether it is working or idle.
 * Status files are best effort: a write failure never interrupts the session.
 */
export default function sessionStatus(pi: ExtensionAPI): void {
  let id: string | undefined;
  let state: SessionState = "idle";
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const publish = (ctx: any, next?: SessionState): void => {
    if (next) state = next;
    id ??= ctx?.sessionManager?.getSessionId?.();
    if (!id) return;
    try {
      writeStatus({
        agent: AGENT,
        id,
        name: pi.getSessionName() || undefined,
        cwd: ctx?.cwd ?? process.cwd(),
        status: state,
        pid: process.pid,
        updated_at: new Date().toISOString(),
        herdr_pane: process.env.HERDR_ENV === "1" ? process.env.HERDR_PANE_ID : undefined,
      });
    } catch {
      // The status file is advisory only.
    }
  };

  pi.on("session_start", (_event, ctx) => {
    id = ctx?.sessionManager?.getSessionId?.();
    publish(ctx, ctx?.isIdle?.() === false ? "working" : "idle");
    heartbeat = setInterval(() => publish(ctx), HEARTBEAT_MS);
    heartbeat.unref?.();
  });
  pi.on("agent_start", (_event, ctx) => publish(ctx, "working"));
  pi.on("tool_execution_start", (_event, ctx) => publish(ctx, "working"));
  pi.on("agent_settled", (_event, ctx) => {
    if (ctx?.isIdle?.() === true) publish(ctx, "idle");
  });
  pi.on("session_shutdown", () => {
    if (heartbeat) clearInterval(heartbeat);
    if (id) {
      try {
        removeStatus(AGENT, id);
      } catch {
        // Nothing to clean up if the file is already gone.
      }
    }
  });
}
