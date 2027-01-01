import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { RunStatus } from "./run-status";

const meta = preview.meta({
  args: {
    status: "running"
  },
  component: RunStatus,
  parameters: {
    layout: "centered"
  }
});

export const Running = meta.story({});

Running.test("Says the state in words", async ({ canvas }) => {
  await expect(canvas.getByText("Running")).toBeVisible();
});

export const WaitingForDecision = meta.story({ args: { status: "waiting-decision" } });

export const Blocked = meta.story({ args: { status: "blocked" } });

export const Merged = meta.story({ args: { status: "merged" } });
