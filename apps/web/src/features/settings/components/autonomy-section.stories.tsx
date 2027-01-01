import type { Autonomy, ConditionState, ProjectAutonomy } from "@szumworks/shared/schemas/autonomy";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { AutonomySettings } from "./autonomy-section";

const MET: Array<ConditionState> = [
  { condition: "approvals", isMet: true, text: "You approved 21 changes in a row without fixes." },
  { condition: "protection", isMet: true, text: "Branch main is protected and needs: test." },
  { condition: "gate", isMet: true, text: "The project's gate is green." },
  { condition: "main-ci", isMet: true, text: "CI on main is green." },
  { condition: "previous", isMet: true, text: "No automatic merge is waiting for its outcome." }
];

function project(values: Partial<ProjectAutonomy> = {}): ProjectAutonomy {
  return {
    approvals: 21,
    conditions: MET,
    isEnabled: false,
    lowered: null,
    projectId: "store",
    projectName: "store",
    required: 20,
    ...values
  };
}

const off: Autonomy = {
  isAllowed: false,
  merges: [],
  projects: [
    project({
      approvals: 4,
      conditions: MET.with(0, {
        condition: "approvals",
        isMet: false,
        text: "You approved 4 changes in a row without fixes. 20 are needed."
      })
    })
  ]
};

const meta = preview.meta({
  args: { autonomy: off, onConfigure: fn(), onSwitch: fn(), pending: false },
  component: AutonomySettings,
  decorators: [withRouter]
});

export const Off = meta.story({});

Off.test("Cannot be switched on while a condition is not met", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Merge automatically: store" })).toBeDisabled();
  await expect(canvas.getByText("Not met")).toBeVisible();
});

export const On = meta.story({
  args: {
    autonomy: {
      isAllowed: true,
      merges: [
        {
          facts: {
            approvals: 21,
            baseCommit: "1111111",
            ci: "passed",
            commit: "2222222aaaa",
            files: ["package.json", "package-lock.json"],
            gateCommands: ["npm run lint", "npm test"],
            mainCi: "passed",
            packages: [{ from: "5.0.1", name: "vitest", to: "5.0.2" }],
            protection: "test",
            required: 20
          },
          mergedAt: "2026-03-02T10:00:00.000Z",
          projectId: "store",
          projectName: "store",
          runId: "run",
          title: "Tool patches"
        }
      ],
      projects: [project({ isEnabled: true })]
    }
  }
});

On.test("Stops every automatic merge with one switch", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText(/vitest 5.0.1 → 5.0.2. CI green on 2222222,/)).toBeVisible();
  await userEvent.click(canvas.getByRole("switch", { name: "Automatic merging is on" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);
});

export const Lowered = meta.story({
  args: {
    autonomy: {
      ...off,
      projects: [project({ lowered: { at: "2026-03-02T10:00:00.000Z", reason: "reverted", runId: "run" } })]
    }
  }
});

Lowered.test("Says why it was switched off", async ({ canvas }) => {
  await expect(canvas.getByText(/because a merged change was reverted/)).toBeVisible();
  await expect(canvas.getByRole("link", { name: "See the run" })).toBeVisible();
});
