import type { Task } from "@szumworks/shared/schemas/task";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { SlicesSection } from "./feature-section";

const AT = "2026-03-02T10:00:00.000Z";

function slice(position: number, values: Partial<Task>): Task {
  return {
    checkKind: null,
    createdAt: AT,
    criteria: ["Greets by name"],
    dependsOn: [],
    description: "",
    id: `slice-${position}`,
    kind: "slice",
    line: "features",
    localOnly: false,
    memberId: null,
    modulePaths: ["apps/api"],
    parentId: "feature",
    parts: [],
    position,
    priority: "medium",
    projectId: "project",
    state: "ready",
    title: "Greeting",
    updatedAt: AT,
    ...values
  };
}

const meta = preview.meta({
  args: {
    slices: [
      slice(1, { state: "done", title: "Greeting in the API" }),
      slice(2, { dependsOn: ["slice-1"], title: "Greeting on the page" })
    ]
  },
  component: SlicesSection,
  decorators: [withRouter]
});

export const Slices = meta.story({});

Slices.test("Says what is merged and what each slice waits for", async ({ canvas }) => {
  await expect(canvas.getByText("1 of 2 slices merged")).toBeVisible();
  await expect(canvas.getByText("After slices: 1")).toBeVisible();
});
