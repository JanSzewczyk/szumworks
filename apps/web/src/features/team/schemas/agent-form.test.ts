import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { expect, test } from "vitest";

import { agentValues } from "../utils/agent-input";
import { AgentFormSchema, type AgentFormValues } from "./agent-form";

const AGENT = agentValues(
  { base: { kind: "agent", ref: "web:developer" }, name: "Dev", role: "developer" },
  DEFAULT_LIMITS
);

function wrongFields(changes: Partial<AgentFormValues>): Array<string> {
  return AgentFormSchema.safeParse({ ...AGENT, ...changes }).error?.issues.map(({ path }) => path.join(".")) ?? [];
}

test.each<[string, Partial<AgentFormValues>, Array<string>]>([
  ["an agent with a base needs no description", {}, []],
  ["an agent without a base needs one", { base: { kind: "none", ref: "" }, description: " " }, ["description"]],
  ["a described agent needs no base", { base: { kind: "none", ref: "" }, description: "Writes" }, []],
  ["a chosen kind needs a name", { base: { kind: "skill", ref: "" } }, ["base"]],
  ["a command needs its text", { base: { kind: "command", ref: " " } }, ["base"]],
  ["a role is not taken for granted", { role: "" }, ["role"]],
  [
    "every field is judged at once",
    { base: { kind: "skill", ref: "" }, maxTurns: Number.NaN, name: "" },
    ["maxTurns", "name", "base"]
  ]
])("%s", (_, changes, fields) => {
  expect(new Set(wrongFields(changes))).toEqual(new Set(fields));
});
