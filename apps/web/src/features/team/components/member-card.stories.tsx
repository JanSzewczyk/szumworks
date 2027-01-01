import type { Member } from "@szumworks/shared/schemas/team";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { MemberCard } from "./member-card";

const MEMBER: Member = {
  baseMissing: false,
  enabled: true,
  id: "developer",
  isDefault: true,
  missingModules: [],
  overrides: {},
  projectId: "project",
  scope: { kind: "project" },
  settings: {
    base: { kind: "none", ref: "" },
    description: "",
    limits: { maxCostUsd: 5, maxMinutes: 30, maxTurns: 60 },
    model: "sonnet",
    name: "Developer",
    permissions: ["read", "edit-code"],
    role: "developer"
  },
  templateId: null,
  versions: []
} as unknown as Member;

const meta = preview.meta({
  args: { member: MEMBER, scope: "Whole project", status: "idle" },
  component: MemberCard,
  decorators: [withRouter]
});

export const Free = meta.story({});

export const Working = meta.story({ args: { status: "working" } });

Working.test("Does not call a member at work idle", async ({ canvas }) => {
  await expect(canvas.getByText("Working")).toBeVisible();
  await expect(canvas.queryByText("Idle")).not.toBeInTheDocument();
});

export const WaitingForAnother = meta.story({ args: { status: "waitingMember" } });

export const WaitingForYou = meta.story({ args: { status: "waitingUser" } });

WaitingForYou.test("Says who the member waits for", async ({ canvas }) => {
  await expect(canvas.getByText("Waiting for you")).toBeVisible();
});

export const Off = meta.story({ args: { status: "off" } });
