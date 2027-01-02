import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { StepsTab } from "./steps-tab";
import { runEvent, runStep, STEPS } from "./story-data";

const meta = preview.meta({
  args: {
    flow: "task",
    log: [runEvent({ stepId: "review-0-1", text: "The tests pass." })],
    steps: STEPS
  },
  component: StepsTab
});

export const Reviewed = meta.story({});

Reviewed.test("Opens the latest step with its log", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 2, name: "Review" })).toBeVisible();
  await expect(canvas.getByText("The tests pass.")).toBeVisible();
});

Reviewed.test("Shows the step the user picks", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: /^Build/ }));
  await expect(canvas.getByRole("heading", { level: 2, name: "Build" })).toBeVisible();
});

export const Blocked = meta.story({
  args: {
    log: [],
    steps: [
      ...STEPS.slice(0, 2),
      runStep({
        failure: { code: "agent-failed", detail: "Cannot find module 'left-pad'" },
        memberId: "developer",
        memberName: "Developer",
        role: "developer",
        status: "failed"
      })
    ]
  }
});

Blocked.test("Says why the step failed", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("Cannot find module 'left-pad'");
});
