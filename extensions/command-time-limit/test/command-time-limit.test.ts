import assert from "node:assert/strict";
import { test } from "node:test";
import commandTimeLimit from "../index.ts";

type Decision = { block: true; reason: string } | undefined;
type Handler = (event: { toolName: string; input: unknown; parentToolCallId?: string }) => Decision;

/** Loads the extension as a main session, or as a subagent child when `child` is set. */
function load(child = false): Handler | undefined {
	const previous = process.env.PI_SUBAGENT_CHILD;
	if (child) process.env.PI_SUBAGENT_CHILD = "1";
	else delete process.env.PI_SUBAGENT_CHILD;
	let handler: Handler | undefined;
	try {
		commandTimeLimit({ on: (_event: string, registered: Handler) => (handler = registered) } as never);
	} finally {
		if (previous === undefined) delete process.env.PI_SUBAGENT_CHILD;
		else process.env.PI_SUBAGENT_CHILD = previous;
	}
	return handler;
}

const decide = (toolName: string, input: unknown) => load()!({ toolName, input });

test("a main session runs bash, bg_wait and ctx_execute only within 60 seconds", () => {
	const cases: [string, Record<string, unknown>, "allowed" | "blocked"][] = [
		["bash", { timeout: 60 }, "allowed"],
		["bash", { timeout: 61 }, "blocked"],
		["bash", {}, "blocked"],
		["bash", { timeout: 0 }, "blocked"],
		["bg_wait", { timeoutMs: 60000 }, "allowed"],
		["bg_wait", { timeoutMs: 60001 }, "blocked"],
		["bg_wait", {}, "blocked"],
		["bg_wait", { id: "run", nonBlocking: true }, "allowed"],
		["ctx_execute", { timeoutMs: 60000 }, "allowed"],
		["ctx_execute", { timeoutMs: 60001 }, "blocked"],
		["ctx_execute", {}, "blocked"],
		["ctx_execute", { background: true }, "allowed"],
		["read", { path: "a" }, "allowed"],
	];
	for (const [toolName, input, expected] of cases) {
		assert.equal(decide(toolName, input)?.block ? "blocked" : "allowed", expected, `${toolName} ${JSON.stringify(input)}`);
	}
});

test("ctx_batch is refused because it cannot state a limit, and the reason names the ways forward", () => {
	const decision = decide("ctx_batch", { commands: ["true"], queries: ["x"] });
	assert.equal(decision?.block, true);
	for (const way of [/ctx_execute.*60000/, /bash.*60/, /`tester`.*async: true/]) assert.match(decision.reason, way);
});

test("a subagent session is not limited", () => {
	assert.equal(load(true), undefined);
});

test("a fault inside the handler does not block the call", (context) => {
	context.mock.method(console, "error", () => {});
	assert.equal(decide("bash", null), undefined);
});
