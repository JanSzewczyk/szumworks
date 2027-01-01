import { DEFAULT_ROUTINE_DAYS, ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { RoutinesTable } from "./routines-table";

function routine(kind: RoutineKind, values: Partial<Routine> = {}): Routine {
  return {
    enabled: false,
    intervalDays: DEFAULT_ROUTINE_DAYS[kind],
    kind,
    lastRunAt: null,
    memberId: null,
    message: "",
    nextRunAt: null,
    projectId: "store",
    runId: null,
    ...values
  };
}

function member(id: string, name: string, role: Member["settings"]["role"]): Member {
  return {
    baseMissing: false,
    enabled: true,
    id,
    isDefault: false,
    missingModules: [],
    origins: {},
    overrides: {},
    projectId: "store",
    scope: { kind: "project" },
    settings: {
      base: { kind: "none", ref: "" },
      description: "",
      maxCostUsd: 5,
      maxTurns: 60,
      model: "sonnet",
      name,
      removedPermissions: [],
      role,
      timeoutMinutes: 30
    },
    templateId: null,
    versions: []
  };
}

const meta = preview.meta({
  args: {
    members: [member("dev", "Developer", "developer"), member("test", "Tester", "tester")],
    onAddHunter: fn(),
    onConfigure: fn(),
    onRun: fn(),
    pending: false,
    project: { name: "store" },
    routines: ROUTINE_KINDS.map((kind) => routine(kind))
  },
  component: RoutinesTable,
  decorators: [withRouter]
});

export const AllOff = meta.story({});

AllOff.test("Switches one on with its usual frequency", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Enabled: Dependency updates, store" }));
  await expect(args.onConfigure).toHaveBeenCalledWith(expect.objectContaining({ kind: "dependencies" }), {
    enabled: true,
    intervalDays: 7,
    memberId: null
  });
});

AllOff.test("Offers only members whose role fits", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("combobox", { name: "Who: Test gaps, store" }));
  const names = (await screen.findAllByRole("option")).map((option) => option.textContent);
  await expect(names).toEqual(["By role", "Tester"]);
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

MemberSwitchedOff.test("Shows who was chosen and lets the user choose again", async ({ args, canvas, userEvent }) => {
  const select = canvas.getByRole("combobox", { name: "Who: Dependency updates, store" });
  await expect(select).toHaveTextContent("Developer (cannot do this)");
  await userEvent.click(select);
  await userEvent.click(await screen.findByRole("option", { name: "By role" }));
  await expect(args.onConfigure).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ memberId: null }));
});
