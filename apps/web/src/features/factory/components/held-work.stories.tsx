import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { HeldReason } from "@szumworks/shared/types/factory";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { workItem } from "~/test/work-story-data";
import { project, runSummary, task } from "../test/story-data";
import { HeldWork } from "./held-work";

function held(reason: HeldReason, detail = "") {
  return { ...workItem({ detail, state: "on-hold", title: reason }), key: `task:${reason}`, reason, taskId: reason };
}

const meta = preview.meta({
  args: {
    held: [
      held("reviews"),
      held("budget"),
      held("gate-not-green"),
      held("line-off"),
      held("project-off"),
      held("container"),
      held("refused", "The branch szumworks/5a3133e0 already exists.")
    ],
    projects: [project({ lines: { ...DEFAULT_LINES, features: { enabled: true, level: 0 } } })],
    runs: [runSummary({ id: "only", status: "waiting-decision" })],
    tasks: [task({ id: "line-off" })]
  },
  component: HeldWork,
  decorators: [withRouter]
});

export const EveryReason = meta.story({});

EveryReason.test("The only change to decide opens at once", async ({ canvas }) => {
  await expect(canvas.getByText("1 change to decide")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Review: reviews" })).toHaveAttribute("href", "/runs/only");
});

EveryReason.test("Each reason leads to where it can be changed", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Change limits: budget" })).toHaveAttribute(
    "href",
    "/team/foreman?tab=config"
  );
  await expect(canvas.getByRole("link", { name: "See the gate: gate-not-green" })).toHaveAttribute(
    "href",
    "/projects/store/gate"
  );
  await expect(canvas.getByRole("link", { name: "Open the project: project-off" })).toHaveAttribute(
    "href",
    "/projects/store"
  );
});

EveryReason.test("A line that only reports is changed in the project", async ({ canvas }) => {
  await expect(canvas.getByText("Line “New features” only reports")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Change lines: line-off" })).toHaveAttribute(
    "href",
    "/projects/store/config"
  );
});

EveryReason.test("A refusal shows its message and no button", async ({ canvas }) => {
  await expect(canvas.getByText("The branch szumworks/5a3133e0 already exists.")).toBeVisible();
  await expect(canvas.queryByRole("link", { name: /: refused/ })).not.toBeInTheDocument();
});

export const ChangesUnderWay = meta.story({ args: { held: [held("reviews")], runs: [runSummary({})] } });

ChangesUnderWay.test("Counts nothing while no change waits for the user", async ({ canvas }) => {
  await expect(canvas.getByText("The limit of changes is reached")).toBeVisible();
});
