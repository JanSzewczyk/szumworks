import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { TemplateInput } from "@szumworks/shared/schemas/team";
import { expect, test } from "vitest";

import { catalog, entry } from "../test/story-data";
import { agentInput, agentValues, isChanged, newAgent, withPermission } from "./agent-input";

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

const CATALOG = {
  ...catalog("web:developer"),
  entries: [entry("web:tester", { model: "haiku" }), entry("web:developer", { model: "inherit" })]
};

test("a new agent gets its name and its model from the catalog, and no role", () => {
  const base = { kind: "agent", ref: "web:tester" } as const;
  const start = newAgent(base, CATALOG);
  expect(start).toEqual({ base, model: "haiku", name: "tester" });
  expect(agentValues(start, DEFAULT_LIMITS).role).toBe("");
});

test("a model that agents cannot have is left to the defaults", () => {
  const base = { kind: "agent", ref: "web:developer" } as const;
  expect(newAgent(base, CATALOG)).toEqual({ base, name: "developer" });
});

test("a base outside the catalog fills nothing", () => {
  const base = { kind: "command", ref: "npm test" } as const;
  expect(newAgent(base, CATALOG)).toEqual({ base });
  expect(newAgent({ kind: "none", ref: "" }, CATALOG)).toEqual({});
});

test("a value set back to what it was is no change", () => {
  expect(isChanged({ ...VALUES }, VALUES)).toBe(false);
  expect(isChanged({ ...VALUES, name: "Web dev" }, VALUES)).toBe(true);
});
