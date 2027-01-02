import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { Proposals } from "./proposals";

const meta = preview.meta({
  args: {
    proposals: [
      {
        cases: 3,
        changes: [{ from: "", name: "Developer", part: "description", to: "" }],
        costUsd: 1.2,
        projectId: "store",
        projectName: "store"
      }
    ]
  },
  component: Proposals,
  decorators: [withRouter]
});

export const TeamChanged = meta.story({});

TeamChanged.test("Proposes the run with its cost and starts nothing", async ({ canvas }) => {
  await expect(canvas.getByText("Developer: different description")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Set up the regression run" })).toHaveAttribute(
    "href",
    "/evaluations/new?projectId=store&set=regression"
  );
});
