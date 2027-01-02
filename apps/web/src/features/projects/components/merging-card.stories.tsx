import type { ConditionState, ProjectAutonomy } from "@szumworks/shared/schemas/autonomy";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { ProjectMerging } from "./merging-card";

const MET: Array<ConditionState> = [
  { condition: "approvals", isMet: true, text: "You approved 21 changes in a row without fixes." },
  { condition: "protection", isMet: true, text: "Branch main is protected and needs: test." },
  { condition: "gate", isMet: true, text: "The project's gate is green." },
  { condition: "main-ci", isMet: true, text: "CI on main is green." },
  { condition: "previous", isMet: true, text: "No automatic merge is waiting for its outcome." }
];

const UNMET = MET.with(0, {
  condition: "approvals",
  isMet: false,
  text: "You approved 4 changes in a row without fixes. 20 are needed."
});

function merging(values: Partial<ProjectAutonomy> = {}): ProjectAutonomy {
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

const meta = preview.meta({
  args: { isAllowed: true, onConfigure: fn(), pending: false, project: merging() },
  component: ProjectMerging,
  decorators: [withRouter]
});

export const Ready = meta.story({});

Ready.test("Is switched on with the saved number, not the typed one", async ({ args, canvas, userEvent }) => {
  const number = canvas.getByRole("textbox", { name: "Approvals in a row without fixes" });
  await userEvent.clear(number);
  await userEvent.type(number, "5");
  await userEvent.click(canvas.getByRole("switch", { name: "Merge automatically" }));
  await expect(args.onConfigure).toHaveBeenCalledExactlyOnceWith({ isEnabled: true, required: 20 });
});

Ready.test("Saves the number and leaves the switch", async ({ args, canvas, userEvent }) => {
  const save = canvas.getByRole("button", { name: "Save number" });
  await expect(save).toBeDisabled();
  const number = canvas.getByRole("textbox", { name: "Approvals in a row without fixes" });
  await userEvent.clear(number);
  await userEvent.type(number, "30");
  await userEvent.click(save);
  await expect(args.onConfigure).toHaveBeenCalledExactlyOnceWith({ isEnabled: false, required: 30 });
});

export const NotReady = meta.story({ args: { project: merging({ approvals: 4, conditions: UNMET }) } });

NotReady.test("Cannot be switched on while a condition is not met", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Merge automatically" })).toBeDisabled();
  await expect(canvas.getByText("Not met")).toBeVisible();
});

export const On = meta.story({ args: { project: merging({ conditions: UNMET, isEnabled: true }) } });

On.test("Can always be switched off", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Merge automatically" }));
  await expect(args.onConfigure).toHaveBeenCalledExactlyOnceWith({ isEnabled: false, required: 20 });
});

export const HeldForAll = meta.story({ args: { isAllowed: false, project: merging({ isEnabled: true }) } });

HeldForAll.test("Leads to the switch over all projects", async ({ canvas }) => {
  await expect(canvas.getByText(/is switched off for all projects/)).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/settings?group=autonomy");
});

export const Lowered = meta.story({
  args: { project: merging({ lowered: { at: "2026-03-02T10:00:00.000Z", reason: "reverted", runId: "run" } }) }
});

Lowered.test("Says why it was switched off", async ({ canvas }) => {
  await expect(canvas.getByText(/because a merged change was reverted/)).toBeVisible();
  await expect(canvas.getByRole("link", { name: "See the run" })).toBeVisible();
});
