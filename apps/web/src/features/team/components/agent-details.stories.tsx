import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { AgentDetails } from "./agent-details";

const SETTINGS = {
  ...DEFAULT_LIMITS,
  base: { kind: "agent", ref: "web:developer" },
  description: "Follow the features folder.\nAsk before adding a dependency.",
  name: "Web developer",
  removedPermissions: ["run-commands"],
  role: "developer"
} as const;

const meta = preview.meta({
  args: {
    about: "Writes and changes TypeScript together with its tests",
    isBaseMissing: false,
    settings: { ...SETTINGS, removedPermissions: [...SETTINGS.removedPermissions] }
  },
  component: AgentDetails
});

export const Based = meta.story({});

Based.test("Reads out the limits and what is left of the permissions", async ({ canvas }) => {
  await expect(canvas.getByText("60 turns, 30 minutes, $5.00 per session")).toBeVisible();
  await expect(
    canvas.getByText("Reads code and documentation, edits code within its scope, writes tests")
  ).toBeVisible();
  await expect(canvas.queryByText("Base missing")).not.toBeInTheDocument();
});

export const BaseMissing = meta.story({ args: { about: undefined, isBaseMissing: true } });

BaseMissing.test("Marks the base", async ({ canvas }) => {
  await expect(canvas.getByText("Base missing")).toBeVisible();
});

export const DescriptionOnly = meta.story({
  args: {
    about: undefined,
    settings: {
      ...SETTINGS,
      base: { kind: "none", ref: "" },
      description: "Proposes at most three improvements at a time",
      removedPermissions: ["read", "add-cards"],
      role: "specialist"
    }
  }
});

DescriptionOnly.test("Says that there is no base and no permission", async ({ canvas }) => {
  await expect(canvas.getByText("Description only")).toBeVisible();
  await expect(canvas.getByText("None")).toBeVisible();
});
