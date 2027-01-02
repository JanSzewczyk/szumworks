import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { member, routine } from "../test/story-data";
import { RoutinesTable } from "./routines-table";

const meta = preview.meta({
  args: {
    members: [member("dev", "Developer", "developer"), member("test", "Tester", "tester")],
    onAddHunter: fn(),
    onRun: fn(),
    pending: false,
    project: { name: "store" },
    routines: ROUTINE_KINDS.map((kind) => routine(kind))
  },
  component: RoutinesTable,
  decorators: [withRouter]
});

export const AllOff = meta.story({});

AllOff.test("Shows the settings without changing them", async ({ canvas }) => {
  await expect(canvas.getAllByText("Off")).toHaveLength(ROUTINE_KINDS.length);
  await expect(canvas.queryByRole("switch")).not.toBeInTheDocument();
  await expect(canvas.queryByRole("combobox")).not.toBeInTheDocument();
});

AllOff.test("Leads to the team when nobody can do it", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Add a team member" })).toBeVisible();
});

export const PutOff = meta.story({
  args: {
    routines: [
      routine("dependencies", {
        enabled: true,
        lastRunAt: "2026-03-02T10:00:00.000Z",
        message: "The daily budget is used up.",
        nextRunAt: "2026-03-09T10:00:00.000Z",
        runId: "run"
      })
    ]
  }
});

PutOff.test("Says why it has not started", async ({ canvas }) => {
  await expect(canvas.getByText("The daily budget is used up.")).toBeVisible();
});

export const MemberSwitchedOff = meta.story({
  args: {
    members: [{ ...member("dev", "Developer", "developer"), enabled: false }],
    routines: [routine("dependencies", { enabled: true, memberId: "dev" })]
  }
});

MemberSwitchedOff.test("Shows who was chosen and that they cannot do it", async ({ canvas }) => {
  await expect(canvas.getByText("Developer (cannot do this)")).toBeVisible();
});
