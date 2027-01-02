import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check, member, routine } from "../test/story-data";
import { ProjectSchedule } from "./project-schedule";

const AT = "2026-03-02T10:00:00.000Z";
const NEXT = "2026-03-09T10:00:00.000Z";

const ran = { lastRunAt: AT, nextRunAt: NEXT, outcome: "ok" } as const;

const meta = preview.meta({
  args: {
    checks: [
      check("security", { ...ran, outcome: "problem", taskId: "task" }),
      check("dependabot", ran),
      check("gate", ran),
      check("names", ran),
      check("ci", { ...ran, enabled: false })
    ],
    factoryEnabled: true,
    members: [member("dev", "Developer", "developer"), member("test", "Tester", "tester")],
    onAddHunter: fn(),
    onRunCheck: fn(),
    onRunRoutine: fn(),
    pending: false,
    project: { enabled: true, id: "store", name: "store" },
    routines: ROUTINE_KINDS.map((kind) =>
      kind === "dependencies"
        ? routine(kind, {
            enabled: true,
            lastRunAt: AT,
            message: "The project gate is not green.",
            nextRunAt: NEXT,
            runId: "run"
          })
        : routine(kind)
    )
  },
  component: ProjectSchedule,
  decorators: [withRouter]
});

export const Scheduled = meta.story({});

Scheduled.test("Counts the checks that are on", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "Enabled checks: 4 of 5" })).toBeVisible();
});

Scheduled.test("Leads to the task of a check and to the run of a routine", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Open task" })).toBeVisible();
  await expect(canvas.getByText("The project gate is not green.")).toBeVisible();
  await expect(canvas.getByRole("link", { name: /02\/03\/2026/ })).toBeVisible();
});

Scheduled.test("Runs a check and a routine on demand", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Run now: Security alerts, store" }));
  await expect(args.onRunCheck).toHaveBeenCalledWith(expect.objectContaining({ kind: "security" }));
  await userEvent.click(canvas.getByRole("button", { name: "Run now: Dependency updates, store" }));
  await expect(args.onRunRoutine).toHaveBeenCalledWith(expect.objectContaining({ kind: "dependencies" }));
});

Scheduled.test("Adds the hunter that looking for improvements needs", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Add an improvement hunter" }));
  await expect(args.onAddHunter).toHaveBeenCalledOnce();
});

Scheduled.test("Leads to the guard to change the checks", async ({ canvas }) => {
  await expect(canvas.queryByRole("switch")).not.toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "Change checks of store" })).toHaveAttribute(
    "href",
    "/team/guard?project=store&tab=config"
  );
});

Scheduled.test("Leads to the foreman to change the recurring work", async ({ canvas }) => {
  await expect(canvas.queryByRole("combobox")).not.toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "Change recurring work of store" })).toHaveAttribute(
    "href",
    "/team/foreman?project=store&tab=config"
  );
});

export const CheckRunning = meta.story({
  args: {
    checks: [
      check("dependabot", {
        ...ran,
        running: true,
        runningSince: new Date(Date.now() - 65_000).toISOString()
      })
    ]
  }
});

CheckRunning.test("Counts how long it has been running", async ({ canvas }) => {
  await expect(canvas.getByText(/^for 1 min/)).toBeVisible();
});

CheckRunning.test("Says that it runs", async ({ canvas }) => {
  await expect(canvas.getByText("Running")).toBeVisible();
  await expect(canvas.queryByText("In the queue")).not.toBeInTheDocument();
});

CheckRunning.test("Cannot start it again", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Run now: Waiting Dependabot PRs, store" })).toBeDisabled();
});

export const CheckWaiting = meta.story({
  args: { checks: [check("dependabot", { ...ran, running: true })] }
});

CheckWaiting.test("Says that it waits, and cannot be started again", async ({ canvas }) => {
  await expect(canvas.getByText("In the queue")).toBeVisible();
  await expect(canvas.queryByText("Running")).not.toBeInTheDocument();
  await expect(canvas.queryByLabelText("Loading")).not.toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Run now: Waiting Dependabot PRs, store" })).toBeDisabled();
});

export const OutdatedName = meta.story({
  args: { checks: [check("names", { ...ran, outcome: "problem", taskId: "task" })] }
});

OutdatedName.test("Leads to the team", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "View team" })).toHaveAttribute("href", "/projects/store/team");
  await expect(canvas.queryByRole("link", { name: "Open task" })).not.toBeInTheDocument();
});

export const NeverRun = meta.story({ args: { checks: [check("security")], routines: [] } });

NeverRun.test("Says that it has not run", async ({ canvas }) => {
  await expect(canvas.getByText("Not run yet")).toBeVisible();
});

export const CouldNotCheck = meta.story({
  args: { checks: [check("security", { ...ran, message: "gh does not respond", outcome: "unknown" })] }
});

CouldNotCheck.test("Says why", async ({ canvas }) => {
  await expect(canvas.getByText("gh does not respond")).toBeVisible();
});

export const NothingOn = meta.story({
  args: {
    checks: CHECK_KINDS.map((kind) => check(kind, { enabled: false })),
    factoryEnabled: false,
    members: [],
    routines: ROUTINE_KINDS.map((kind) => routine(kind))
  }
});

NothingOn.test("Says that everything is off", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "All checks are off" })).toBeVisible();
  await expect(canvas.getByText(/The factory is off, so recurring work/)).toBeVisible();
});

export const ProjectOff = meta.story({
  args: { factoryEnabled: false, project: { enabled: false, id: "store", name: "store" } }
});

ProjectOff.test("Says that nothing starts and leads to the project", async ({ canvas }) => {
  await expect(canvas.getByText(/The project is off/)).toBeVisible();
  await expect(canvas.getByRole("link", { name: "View project" })).toBeVisible();
  await expect(canvas.queryByText(/The factory is off/)).not.toBeInTheDocument();
});
