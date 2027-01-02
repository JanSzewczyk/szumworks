import * as React from "react";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { gateRun, gateRunSummary, project } from "../test/story-data";
import { GateTab } from "./gate-tab";

const meta = preview.meta({
  args: {
    history: [],
    onRun: fn(),
    project: project(),
    run: gateRun("passed", ["passed", "passed", "passed"])
  },
  component: GateTab
});

export const Passed = meta.story({});

Passed.test("Says that everything passed and runs the gate again", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByRole("heading", { name: "All commands passed" })).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Run the gate" }));
  await expect(args.onRun).toHaveBeenCalledOnce();
});

export const Failed = meta.story({ args: { run: gateRun("failed", ["passed", "failed", "skipped"]) } });

Failed.test("Names the command that failed", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "npm run type-check failed" })).toBeVisible();
});

const failed = gateRun("failed", ["passed", "failed", "skipped"]);

export const FailedWithOutput = meta.story({
  args: {
    run: {
      ...failed,
      steps: failed.steps.map((step) =>
        step.status === "failed" ? { ...step, exitCode: 1, output: "1 error found" } : step
      )
    }
  },
  render: function NextRun(args) {
    const [run, setRun] = React.useState(args.run);
    return (
      <GateTab
        {...args}
        onRun={() => setRun({ ...gateRun("running", ["running", "pending", "pending"]), id: "next" })}
        run={run}
      />
    );
  }
});

FailedWithOutput.test(
  "Opens the output of the failed command, and none in the next run",
  async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("1 error found")).toBeVisible();
    /** Closed and opened by hand, so it is the user's choice that must not last. */
    await userEvent.click(canvas.getByRole("button", { name: "Output of npm run type-check" }));
    await userEvent.click(canvas.getByRole("button", { name: "Output of npm run type-check" }));
    await expect(canvas.getByText("1 error found")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Run the gate" }));

    await expect(canvas.getByRole("heading", { name: "Running command 1 of 3" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
  }
);

export const Running = meta.story({ args: { run: gateRun("running", ["passed", "running", "pending"]) } });

Running.test("Counts the commands and does not start a second run", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "Running command 2 of 3" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: /The gate is running/ })).toBeDisabled();
});

export const Interrupted = meta.story({ args: { run: gateRun("interrupted", ["passed", "skipped", "skipped"]) } });

Interrupted.test("Says the remaining commands were skipped", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "The gate was interrupted" })).toBeVisible();
  await expect(canvas.getByText(/remaining commands were skipped/)).toBeVisible();
});

export const NeverRun = meta.story({ args: { run: null } });

NeverRun.test("Lists the commands the gate will run", async ({ canvas }) => {
  await expect(canvas.getByText("3 commands on a fresh copy of main")).toBeVisible();
  await expect(canvas.getByText("npm ci")).toBeVisible();
  await expect(canvas.getByText("npm run test")).toBeVisible();
});

export const NoFolder = meta.story({ args: { project: project({ folderState: "missing" }) } });

NoFolder.test("Cannot run without the folder", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Run the gate" })).toBeDisabled();
});

export const WithHistory = meta.story({
  args: {
    history: [
      gateRunSummary({ id: "gate" }),
      gateRunSummary({ commit: "b02c9e1aa", id: "stale", status: "running" }),
      gateRunSummary({ id: "earlier" })
    ]
  }
});

WithHistory.test("Lists only the finished runs before the last one", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "Previous runs" })).toBeVisible();
  await expect(canvas.getAllByRole("row")).toHaveLength(2);
  await expect(canvas.queryByText("b02c9e1")).toBeNull();
});
