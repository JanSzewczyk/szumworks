import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { TemplateInput } from "@szumworks/shared/schemas/team";
import { expect, test } from "vitest";

import { agentInput, agentValues, withPermission } from "./agent-input";

/** Follows the defaults in its model and its limits, except the turns. */
const AGENT: TemplateInput = {
  base: { kind: "agent", ref: "web:developer" },
  maxTurns: 90,
  name: "Dev",
  role: "developer"
};

const VALUES = agentValues(AGENT, DEFAULT_LIMITS);

test("the form starts with the defaults for what the agent leaves out", () => {
  expect(VALUES).toEqual({
    ...DEFAULT_LIMITS,
    ...AGENT,
    description: "",
    removedPermissions: []
  });
});

test("saving something else leaves the agent following the defaults", () => {
  expect(agentInput({ ...VALUES, name: "Web dev" }, AGENT, DEFAULT_LIMITS)).toEqual({ ...AGENT, name: "Web dev" });
});

test("a changed value belongs to the agent", () => {
  expect(agentInput({ ...VALUES, model: "opus" }, AGENT, DEFAULT_LIMITS)).toEqual({ ...AGENT, model: "opus" });
});

test("a value set back to the default follows it again", () => {
  const { maxTurns, ...rest } = AGENT;
  expect(maxTurns).not.toBe(DEFAULT_LIMITS.maxTurns);
  expect(agentInput({ ...VALUES, maxTurns: DEFAULT_LIMITS.maxTurns }, AGENT, DEFAULT_LIMITS)).toEqual(rest);
});

test("a value the agent sets to the default itself stays its own", () => {
  const pinned = { ...AGENT, model: DEFAULT_LIMITS.model };
  const values = agentValues(pinned, DEFAULT_LIMITS);
  expect(agentInput({ ...values, name: "Web dev" }, pinned, DEFAULT_LIMITS)).toEqual({ ...pinned, name: "Web dev" });
});

test("permissions stay in the order of the role", () => {
  const start = { removedPermissions: [...withPermission(VALUES, "run-commands", false)], role: VALUES.role };
  const both = { ...start, removedPermissions: withPermission(start, "edit-tests", false) };

  expect(both.removedPermissions).toEqual(["edit-tests", "run-commands"]);
  expect(withPermission(both, "edit-tests", true)).toEqual(start.removedPermissions);
});
