import { expect, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { activity, WEEKS } from "../test/story-data";
import { weekRows } from "../utils/activity";
import { ActivitySpark } from "./activity-spark";

const meta = preview.meta({
  args: { max: 70, rows: weekRows(WEEKS, activity()) },
  /** The chart comes in its own file. On a slow computer that takes longer than a test waits for it. */
  async beforeEach() {
    await import("./activity-spark-chart");
  },
  component: ActivitySpark
});

export const Busy = meta.story({});

Busy.test("Says the totals on focus", async ({ canvas, userEvent }) => {
  const chart = canvas.getByRole("img", { name: "Last 3 months. Commits: 66, tasks: 13, checks: 47" });
  await userEvent.tab();
  await expect(chart).toHaveFocus();
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("Commits66");
  await waitFor(() => expect(chart.querySelectorAll(".recharts-rectangle")).toHaveLength(9));
});

export const Quiet = meta.story({ args: { rows: weekRows(WEEKS, undefined) } });

Quiet.test("Says there was nothing", async ({ canvas }) => {
  await expect(canvas.getByRole("img", { name: "Last 3 months. Commits: 0, tasks: 0, checks: 0" })).toBeVisible();
});
