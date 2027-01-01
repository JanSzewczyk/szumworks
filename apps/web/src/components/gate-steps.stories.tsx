import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { gateStep } from "~/features/runs/story-data";

import { GateSteps } from "./gate-steps";

const meta = preview.meta({
  args: {
    steps: [gateStep(), gateStep({ command: "npm run lint", durationMs: 800 })]
  },
  component: GateSteps
});

export const Passed = meta.story({});

Passed.test("Says where each command ran", async ({ args, canvas }) => {
  await expect(canvas.getAllByRole("listitem")).toHaveLength(args.steps.length);
  await expect(canvas.getAllByText(/whole repository/)).toHaveLength(args.steps.length);
});

export const Failed = meta.story({
  args: {
    steps: [
      gateStep({ exitCode: 1, module: "apps/web", output: "1 test failed", status: "failed" }),
      gateStep({ command: "npm run build", durationMs: null, exitCode: null, status: "skipped" })
    ]
  }
});

Failed.test("Shows the exit code and keeps the output folded", async ({ canvas, userEvent }) => {
  await expect(canvas.getByText(/apps\/web.*code 1/)).toBeVisible();
  await expect(canvas.getByText("1 test failed")).not.toBeVisible();
  await userEvent.click(canvas.getByText("Command output"));
  await expect(canvas.getByText("1 test failed")).toBeVisible();
});
