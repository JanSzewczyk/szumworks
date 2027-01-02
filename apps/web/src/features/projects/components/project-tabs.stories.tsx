import { Tabs } from "@szum-tech/design-system";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { ProjectTabs } from "./project-tabs";

const meta = preview.meta({
  args: { gate: "failed" },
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
