import type { SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { expect, test } from "vitest";
import { NOTHING_SPENT } from "#adapters/agent-runner";
import { absentPlugins, endOf, spentBy } from "#adapters/claude-agent";

const QUIET = { error: null, isLimited: false, limitResetsAt: null, text: "" };
const MODEL = { cacheCreationInputTokens: 1, cacheReadInputTokens: 2, inputTokens: 3, outputTokens: 4 };

/** Only the fields the adapter reads. */
function message(values: object): SDKResultMessage {
  return {
    errors: [],
    is_error: false,
    modelUsage: { haiku: MODEL },
    num_turns: 2,
    result: "",
    subtype: "success",
    total_cost_usd: 0.5,
    type: "result",
    ...values
  } as unknown as SDKResultMessage;
}

test("a plugin that is not loaded or is broken is absent, and the built-in ones do not matter", () => {
  const expected = ["a", "b", "c"].map((name) => ({ folder: `/${name}`, name }));
  const loaded = ["a", "b", "cc-plugin-x"].map((name) => ({ name, path: `/${name}` }));
  const errors = [{ message: "", plugin: "b@inline", type: "dependency-unsatisfied" }];

  expect(absentPlugins(expected, { plugin_errors: errors, plugins: loaded })).toEqual(["b", "c"]);
});

test("the cost of a resumed session counts once, whether or not it goes on from the earlier total", () => {
  const before = { costUsd: 0.4, tokens: { cacheRead: 1, cacheWrite: 1, input: 1, output: 1 }, turns: 3 };

  expect(spentBy(message({}), NOTHING_SPENT)).toEqual({
    costUsd: 0.5,
    tokens: { cacheRead: 2, cacheWrite: 1, input: 3, output: 4 },
    turns: 2
  });
  expect(spentBy(message({ total_cost_usd: 0.5 }), before)).toMatchObject({ costUsd: 0.5, turns: 5 });
  expect(spentBy(message({ total_cost_usd: 0.1 }), before)).toMatchObject({ costUsd: 0.5, tokens: { input: 4 } });
});

test.each([
  ["a result", { structured_output: { status: "done" } }, QUIET, { kind: "result", output: { status: "done" } }],
  ["no structured result", { result: "text" }, QUIET, { detail: "text", kind: "no-result" }],
  ["too many turns", { subtype: "error_max_turns" }, QUIET, { kind: "limit", limit: "turns" }],
  ["the cost limit", { subtype: "error_max_budget_usd" }, QUIET, { kind: "limit", limit: "cost" }],
  [
    "a used-up subscription",
    { is_error: true },
    { ...QUIET, isLimited: true, limitResetsAt: new Date(0) },
    { kind: "usage-limit", resetsAt: new Date(0) }
  ],
  [
    "no sign-in",
    { is_error: true, result: "Please run /login" },
    { ...QUIET, error: "authentication_failed" },
    { detail: "Please run /login", kind: "signed-out" }
  ],
  [
    "an overloaded server",
    { is_error: true },
    { ...QUIET, error: "overloaded", text: "Overloaded" },
    { detail: "Overloaded", isTransient: true, kind: "failed" }
  ]
])("a session that ended with %s", (_name, values, signals, end) => {
  expect(endOf(message(values), signals)).toEqual(end);
});
