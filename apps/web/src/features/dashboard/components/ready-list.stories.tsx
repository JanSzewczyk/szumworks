import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { ReadyList } from "./ready-list";

const meta = preview.meta({
  args: {
    projectNames: new Map([["store", "store"]]),
    waiting: [
      {
        detail: "",
        priority: "high",
        projectId: "store",
        reason: null,
        taskId: "1",
        title: "Count quantities in the cart"
      },
      {
        detail: "",
        priority: "medium",
        projectId: "store",
        reason: "reviews",
        taskId: "2",
        title: "Validate the discount code"
      },
      {
        detail: "A plugin is missing: code-quality",
        priority: "low",
        projectId: "store",
        reason: "refused",
        taskId: "3",
        title: "Update the checkout form"
      }
    ]
  },
  component: ReadyList,
  decorators: [withRouter]
});

export const WithReasons = meta.story({});

WithReasons.test("Says why each task has not started", async ({ canvas }) => {
  await expect(canvas.getByText("store: starts at the next opportunity")).toBeVisible();
  await expect(canvas.getByText(/already wait for your decision/)).toBeVisible();
  await expect(canvas.getByText("store: A plugin is missing: code-quality")).toBeVisible();
});

WithReasons.test("Shows the priority of each task", async ({ canvas }) => {
  const icons = canvas.getAllByRole("img", { name: /priority/ });
  await expect(icons.map((icon) => icon.getAttribute("aria-label"))).toEqual([
    "High priority",
    "Medium priority",
    "Low priority"
  ]);
});
