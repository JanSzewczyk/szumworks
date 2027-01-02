import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { gateStep } from "~/test/gate-step";

import { GateSteps } from "./gate-steps";

const meta = preview.meta({
  args: {
    steps: [gateStep(), gateStep({ command: "npm run lint", durationMs: 800 })]
  },
  component: GateSteps
});

export const Passed = meta.story({});

Passed.test("Says where the commands ran and how each ended", async ({ args, canvas }) => {
  await expect(canvas.getByRole("list", { name: "whole repository" })).toBeVisible();
  await expect(canvas.getAllByRole("listitem")).toHaveLength(args.steps.length);
  await expect(canvas.getAllByRole("img", { name: "OK" })).toHaveLength(args.steps.length);
});

export const Grouped = meta.story({
  args: {
    moduleName: () => "web",
    prepareCommand: "npm ci",
    steps: [
      gateStep({ command: "npm ci" }),
      gateStep({ command: "npm run check" }),
      gateStep({ command: "npm run test", cwd: "apps/web", module: "apps/web" })
    ]
  }
});

Grouped.test("Sets apart the preparation, the repository and each module", async ({ canvas }) => {
  await expect(canvas.getByRole("list", { name: /Preparation/ })).toHaveTextContent("npm ci");
  await expect(canvas.getByRole("list", { name: "whole repository" })).toHaveTextContent("npm run check");
  await expect(canvas.getByRole("list", { name: "web apps/web" })).toHaveTextContent("npm run test");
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
  await expect(canvas.getByText(/code 1/)).toBeVisible();
  await expect(canvas.getByText("skipped")).toBeVisible();
  await expect(canvas.queryByText("1 test failed")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Output of npm test" }));
  await expect(await canvas.findByText("1 test failed")).toBeVisible();
});

export const Running = meta.story({
  args: {
    steps: [
      gateStep({ status: "running" }),
      gateStep({ command: "npm run build", durationMs: null, exitCode: null, status: "pending" })
    ]
  }
});

Running.test("Marks the command under way and the one that waits", async ({ canvas }) => {
  await expect(canvas.getByRole("status", { name: "Running" })).toBeVisible();
  await expect(canvas.getByText("waiting")).toBeVisible();
});
