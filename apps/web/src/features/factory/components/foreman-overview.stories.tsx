import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { factoryState } from "~/test/factory-story-data";
import { workItem } from "~/test/work-story-data";
import { project, runSummary, task } from "../test/story-data";
import { ForemanOverview } from "./foreman-overview";

const NOW = new Date();
const LIMITS = { ...factoryState().limits, dailyBudgetUsd: 10, maxRuns: 3 };

function minutesAgo(minutes: number): string {
  return new Date(NOW.getTime() - minutes * 60_000).toISOString();
}

const PROJECTS = [
  project(),
  project({ id: "shop", lines: { ...DEFAULT_LINES, features: { enabled: false, level: 1 } }, name: "shop" })
];

const TASKS = [
  task({ id: "filter", priority: "high" }),
  task({ id: "export", priority: "medium" }),
  task({ id: "shortcuts", priority: "low" })
];

const FINISHED = [
  runSummary({
    finishedAt: minutesAgo(3 * 24 * 60),
    id: "sorting",
    status: "merged",
    taskId: "filter",
    title: "Sort the clients"
  }),
  runSummary({
    finishedAt: minutesAgo(4 * 24 * 60),
    flow: "dependencies",
    id: "dependencies",
    status: "discarded",
    title: "Update the dependencies"
  })
];

const ACTIVE = [
  runSummary({
    createdAt: minutesAgo(30),
    currentStep: { kind: "build", memberId: "next", memberName: "Next.js developer", startedAt: minutesAgo(12) },
    id: "filter-run",
    taskId: "filter"
  }),
  runSummary({
    createdAt: minutesAgo(20),
    currentStep: { kind: "build", memberId: "python", memberName: "Python developer", startedAt: minutesAgo(4) },
    id: "export-run",
    projectId: "shop",
    projectName: "shop",
    status: "waiting-answer",
    taskId: "export",
    title: "Test the CSV export"
  })
];

const DECISIONS = [
  runSummary({
    id: "first",
    status: "waiting-decision",
    taskId: "filter",
    title: "First change",
    updatedAt: minutesAgo(5000)
  }),
  runSummary({
    id: "second",
    status: "waiting-decision",
    taskId: "filter",
    title: "Second change",
    updatedAt: minutesAgo(5001)
  })
];

const meta = preview.meta({
  args: {
    factory: factoryState({
      activeRunIds: ["filter-run", "export-run"],
      limits: LIMITS,
      spentTodayUsd: 4.2
    }),
    now: NOW,
    projects: PROJECTS,
    runs: [...ACTIVE, ...DECISIONS, ...FINISHED],
    tasks: TASKS,
    work: [
      workItem({ key: "routine:store:dead-code", kind: "routine", priority: null, taskId: null, title: "Dead code" }),
      workItem({ reason: "project-runs", taskId: "form" }),
      workItem({ reason: "reviews", state: "on-hold", taskId: "header" }),
      workItem({
        priority: "low",
        projectId: "shop",
        reason: "line-off",
        state: "on-hold",
        taskId: "shortcuts",
        title: "Shortcuts"
      })
    ]
  },
  component: ForemanOverview,
  decorators: [
    withRouter,
    (Story) => (
      <div className="flex flex-col gap-8">
        <Story />
      </div>
    )
  ]
});

export const Working = meta.story({});

Working.test("Shows places, cost, queue and work on hold", async ({ canvas }) => {
  await expect(canvas.getByText("2 of 3")).toBeVisible();
  await expect(canvas.getByText("$4.20 of $10.00")).toBeVisible();
  await expect(canvas.getByRole("progressbar", { name: "Cost today" })).toHaveAttribute("aria-valuenow", "42");
  await expect(canvas.getByRole("progressbar", { name: "Places taken" })).toHaveAttribute("aria-valuetext", "2 of 3");
  await expect(canvas.getByText("In the queue").nextElementSibling).toHaveTextContent("2");
  await expect(canvas.getByRole("link", { name: "See the queue" })).toHaveAttribute("href", "/team?tab=work");
  await expect(canvas.getByText("On hold", { selector: "dt" }).nextElementSibling).toHaveTextContent("2");
  await expect(canvas.getByRole("link", { name: "Change limits" })).toHaveAttribute("href", "/team/foreman?tab=config");
});

Working.test("Shows who works on what, and the free places", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Filter invoices by date" })).toHaveAttribute(
    "href",
    "/runs/filter-run"
  );
  await expect(canvas.getByText("store, Next.js developer")).toBeVisible();
  await expect(canvas.getByText("12 min")).toBeVisible();
  await expect(canvas.getByText("1 free place")).toBeVisible();
});

Working.test("A run that waits for an answer keeps its place and counts no time", async ({ canvas }) => {
  await expect(canvas.getByText("Waiting for an answer")).toBeVisible();
  await expect(canvas.queryByText("4 min")).not.toBeInTheDocument();
});

Working.test("Work on hold says why and leads to where it can be changed", async ({ canvas }) => {
  await expect(canvas.getByText("2 changes to decide")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Review: New page header" })).toHaveAttribute(
    "href",
    "/runs?projectId=store"
  );
  await expect(canvas.getByText("Line “New features” is off")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Change lines: Shortcuts" })).toHaveAttribute(
    "href",
    "/team/foreman?project=shop&tab=config"
  );
  await expect(canvas.getByRole("link", { name: "Shortcuts" })).toHaveAttribute("href", "/tasks?task=shortcuts");
});

export const NothingWaits = meta.story({
  args: { factory: factoryState(), runs: FINISHED, work: [] }
});

NothingWaits.test("Says so, and offers every place", async ({ canvas }) => {
  await expect(canvas.getByText("Nothing is on hold")).toBeVisible();
  await expect(canvas.getByText("2 free places")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Set a budget" })).toBeVisible();
  await expect(canvas.queryByRole("progressbar", { name: "Cost today" })).not.toBeInTheDocument();
});

NothingWaits.test("Shows what has come of the last runs", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Sort the clients" })).toHaveAttribute("href", "/runs/sorting");
  await expect(canvas.getByText("Merged")).toBeVisible();
  await expect(canvas.getByRole("img", { name: "Recurring work" })).toBeVisible();
});

export const Off = meta.story({
  args: {
    factory: factoryState({ enabled: false }),
    runs: FINISHED,
    work: [workItem({ reason: "factory-off" }), workItem({ reason: "factory-off", taskId: "other" })]
  }
});

Off.test("Says that nothing starts, and counts every task as queued", async ({ canvas }) => {
  await expect(canvas.getByText("The factory is off")).toBeVisible();
  await expect(canvas.getByText("In the queue").nextElementSibling).toHaveTextContent("2");
  await expect(canvas.queryByRole("heading", { name: "Now" })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("heading", { name: "On hold" })).not.toBeInTheDocument();
});

export const OffWithARunUnderWay = meta.story({
  args: { factory: factoryState({ activeRunIds: ["filter-run"], enabled: false }), runs: ACTIVE, work: [] }
});

OffWithARunUnderWay.test("The run stays, but no place is offered", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Filter invoices by date" })).toBeVisible();
  await expect(canvas.queryByText(/free place/)).not.toBeInTheDocument();
});

export const FirstVisit = meta.story({
  args: { factory: factoryState({ enabled: false, spentTodayUsd: 0 }), projects: [], routines: [], runs: [], tasks: [] }
});

FirstVisit.test("Shows only the notice and the numbers", async ({ canvas }) => {
  await expect(canvas.getByText("0 of 2")).toBeVisible();
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
});
