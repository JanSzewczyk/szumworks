import { Tabs } from "@szum-tech/design-system";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { ProjectTabs } from "./project-tabs";

const meta = preview.meta({
  args: { gate: "failed", schedule: null },
  component: ProjectTabs,
  decorators: [
    (Story) => (
      <Tabs value="overview">
        <Story />
      </Tabs>
    )
  ]
});

export const FailedGate = meta.story({});

FailedGate.test("Marks a red gate on its tab", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Gate Failed" })).toBeVisible();
  await expect(canvas.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
});

export const RunningGate = meta.story({ args: { gate: "running" } });

RunningGate.test("Marks a running gate", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Gate Running" })).toBeVisible();
});

export const InterruptedGate = meta.story({ args: { gate: "interrupted" } });

export const PassedGate = meta.story({ args: { gate: "passed" } });

PassedGate.test("Says nothing about a green gate", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Gate" })).toBeVisible();
});

export const CheckFoundProblem = meta.story({ args: { gate: "passed", schedule: "problem" } });

CheckFoundProblem.test("Marks the schedule tab", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Schedule Problem" })).toBeVisible();
});

export const CheckRunning = meta.story({ args: { gate: "passed", schedule: "running" } });

CheckRunning.test("Marks a running check", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Schedule Running" })).toBeVisible();
});

export const CheckNotRun = meta.story({ args: { gate: "passed", schedule: "unknown" } });

CheckNotRun.test("Marks a check that could not run", async ({ canvas }) => {
  await expect(canvas.getByRole("tab", { name: "Schedule Could not check" })).toBeVisible();
});
