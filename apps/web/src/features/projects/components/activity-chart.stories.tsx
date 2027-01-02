import { expect, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { activity, WEEKS } from "../test/story-data";
import { weekRows } from "../utils/activity";
import ActivityChart from "./activity-chart";

const meta = preview.meta({
  args: { rows: weekRows(WEEKS, activity()) },
  component: ActivityChart
});

export const Busy = meta.story({});

Busy.test("Draws the weeks without a legend", async ({ canvas, canvasElement }) => {
  await waitFor(() => expect(canvasElement.querySelectorAll(".recharts-rectangle")).toHaveLength(9));
  await expect(canvas.getByText("5 Oct")).toBeVisible();
  await expect(canvas.queryByText("Commits")).not.toBeInTheDocument();
});

export const OnlyCommits = meta.story({
  args: { rows: weekRows(WEEKS, activity({ checks: [], tasks: [] })) }
});
