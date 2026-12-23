import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const LIMIT_SECONDS = 60;
const LIMIT_MS = LIMIT_SECONDS * 1000;
const HAND_OFF = "For a long job, hand the exact command and directory to the `tester` subagent with async: true.";

const withinLimit = (value: unknown, limit: number) => typeof value === "number" && value > 0 && value <= limit;

/** Why a main session may not run this tool call, or undefined when it may. */
function refusalReason(toolName: string, input: Record<string, unknown>): string | undefined {
	switch (toolName) {
		case "bash":
			if (withinLimit(input.timeout, LIMIT_SECONDS)) return;
			return `Blocked: in a main session bash needs \`timeout\` of at most ${LIMIT_SECONDS} (seconds). Set it if the command is quick. ${HAND_OFF}`;
		case "bg_wait":
			if (input.nonBlocking === true || withinLimit(input.timeoutMs, LIMIT_MS)) return;
			return `Blocked: in a main session a blocking bg_wait needs \`timeoutMs\` of at most ${LIMIT_MS}. Otherwise pass nonBlocking: true with the run id.`;
		case "ctx_execute":
			// background: true returns as soon as the process has started.
			if (input.background === true || withinLimit(input.timeoutMs, LIMIT_MS)) return;
			return `Blocked: in a main session ctx_execute needs \`timeoutMs\` of at most ${LIMIT_MS}. Set it if the code is quick. ${HAND_OFF}`;
		case "ctx_batch":
			// ctx_batch has no field for a limit and runs for up to 10 minutes.
			return `Blocked: ctx_batch cannot state a time limit. Use ctx_execute with \`timeoutMs\` of at most ${LIMIT_MS} (it also indexes output for ctx_search) or bash with \`timeout\` of at most ${LIMIT_SECONDS}. ${HAND_OFF}`;
	}
}

export default function commandTimeLimit(pi: ExtensionAPI) {
	// pi-subagents sets this in the process that hosts background children. Its
	// foreground children run inside the main process but load no ambient extensions.
	if (process.env.PI_SUBAGENT_CHILD === "1") return;

	pi.on("tool_call", (event) => {
		// Pi blocks the call when a tool_call handler throws, so a fault here must not escape.
		try {
			const reason = refusalReason(event.toolName, event.input as Record<string, unknown>);
			if (reason) return { block: true, reason };
		} catch (error) {
			console.error("command-time-limit:", error);
		}
	});
}
