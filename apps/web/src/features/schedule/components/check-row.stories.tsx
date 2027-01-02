import { Table, TableBody } from "@szum-tech/design-system";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check } from "../test/story-data";
import { CheckRow } from "./check-row";

const meta = preview.meta({
  args: { check: check("security"), onConfigure: fn(), onRun: fn(), projectName: "store" },
  component: CheckRow,
  decorators: [
    withRouter,
    (Story) => (
      <Table aria-label="Checks">
        <TableBody>
          <Story />
        </TableBody>
      </Table>
    )
  ]
});

export const NeverRun = meta.story({});

NeverRun.test("Says it has not run", async ({ canvas }) => {
  await expect(canvas.getByText("Not run yet")).toBeVisible();
});

NeverRun.test("Runs on demand", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Run now: Security alerts, store" }));
  await expect(args.onRun).toHaveBeenCalledOnce();
});

NeverRun.test("Keeps the frequency when switched off", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Enabled: Security alerts, store" }));
  await expect(args.onConfigure).toHaveBeenCalledWith({ enabled: false, intervalMinutes: 1440 });
});

export const Problem = meta.story({
  args: { check: check("security", { lastRunAt: "2026-03-02T10:00:00.000Z", outcome: "problem", taskId: "task" }) }
});

Problem.test("Shows the result and leads to its task", async ({ canvas }) => {
  await expect(canvas.getByText("Problem")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Open task" })).toBeVisible();
});

export const CouldNotCheck = meta.story({
  args: { check: check("security", { message: "gh does not respond", outcome: "unknown" }) }
});

CouldNotCheck.test("Says why", async ({ canvas }) => {
  await expect(canvas.getByText("gh does not respond")).toBeVisible();
});

export const Running = meta.story({
  args: { check: check("security", { outcome: "ok", running: true, runningSince: "2026-03-02T10:00:00.000Z" }) }
});

Running.test("Says that it runs", async ({ canvas }) => {
  await expect(canvas.getByText("Running")).toBeVisible();
});

Running.test("Cannot be started again", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Run now: Security alerts, store" })).toBeDisabled();
});

export const Waiting = meta.story({ args: { check: check("security", { outcome: "ok", running: true }) } });

Waiting.test("Says that it waits, and cannot be started again", async ({ canvas }) => {
  await expect(canvas.getByText("In the queue")).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Run now: Security alerts, store" })).toBeDisabled();
});
