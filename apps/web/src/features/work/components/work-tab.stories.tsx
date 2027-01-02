import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import type { CheckKind } from "@szumworks/shared/types/check";
import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { workItem } from "~/test/work-story-data";
import type { WorkOrder } from "../mutations/use-work-order";
import { WorkTab } from "./work-tab";

const NOW = new Date(2027, 0, 2, 21, 30);

/** The times of work under way count from the real clock. */
function ago(seconds: number): string {
  return new Date(Date.now() - seconds * 1000).toISOString();
}

function check(checkKind: CheckKind, title: string, values: Parameters<typeof workItem>[0] = {}) {
  const projectId = values.projectId ?? "store";
  return workItem({
    agent: "guard",
    checkKind,
    key: `check:${projectId}:${checkKind}`,
    kind: "check",
    priority: "high",
    taskId: null,
    title,
    ...values
  });
}

const PLANNED = [
  check("ci", "Red CI on the main branch", {
    plannedAt: new Date(2027, 0, 2, 21, 29).toISOString(),
    projectId: "shop",
    state: "planned"
  }),
  check("dependabot", "Waiting Dependabot PRs", {
    plannedAt: new Date(2027, 0, 2, 21, 52).toISOString(),
    priority: "medium",
    state: "planned"
  }),
  check("names", "Outdated agent names", {
    plannedAt: new Date(2027, 0, 3, 6).toISOString(),
    priority: "low",
    state: "planned"
  })
];

const WORK = [
  workItem({
    key: "run:filter",
    priority: "high",
    runId: "filter",
    runStatus: "running",
    startedAt: ago(12 * 60 + 5),
    state: "working",
    step: "build",
    title: "Filter invoices by date"
  }),
  workItem({
    key: "run:asking",
    priority: null,
    runId: "asking",
    runStatus: "waiting-answer",
    startedAt: ago(60),
    state: "working",
    step: "build",
    taskId: null,
    title: "A change of a removed task"
  }),
  workItem({
    key: "run:limited",
    projectId: "shop",
    runId: "limited",
    runStatus: "waiting-limit",
    startedAt: ago(60),
    state: "working",
    step: "review",
    title: "Test the CSV export"
  }),
  check("gate", "Gate on a fresh main branch", { startedAt: ago(5), state: "working" }),
  workItem({ key: "run:budget", reason: "budget", runId: "budget", runStatus: "waiting-slot", title: "Sent back" }),
  workItem({
    key: "run:reviews",
    reason: "reviews",
    runId: "reviews",
    runStatus: "waiting-slot",
    title: "Sent back too"
  }),
  check("security", "Security alerts"),
  workItem({
    detail: "No agent can do it.",
    key: "routine:store:dead-code",
    kind: "routine",
    priority: null,
    taskId: null,
    title: "Dead code"
  }),
  workItem({ reason: "project-runs", taskId: "form", title: "Validate the contact form" }),
  workItem({ reason: "line-off", state: "on-hold", taskId: "shortcuts", title: "Shortcuts" }),
  ...PLANNED
];

const PINNED = [
  check("security", "Security alerts", { isPinned: true }),
  workItem({ isPinned: true, taskId: "form", title: "Validate the contact form" }),
  workItem({ taskId: "export", title: "Export to PDF" }),
  workItem({ isPinned: true, reason: "line-off", state: "on-hold", taskId: "shortcuts", title: "Shortcuts" })
];

function orderOf(work: WorkOrder["work"]): WorkOrder {
  return { onDragEnd: fn(), onDragStart: fn(), onMove: fn(), onRestore: fn(), onUnpin: fn(), work };
}

const meta = preview.meta({
  args: {
    isFactoryOn: true,
    now: NOW,
    onQueue: fn(),
    order: orderOf(WORK),
    /** Only what the table reads. */
    projects: ["store", "shop"].map((name) => ({ id: name, lines: DEFAULT_LINES, name })) as Array<Project>,
    queueing: null,
    runs: [] as Array<RunSummary>,
    tasks: [] as Array<Task>
  },
  component: WorkTab,
  decorators: [
    withRouter,
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
      </div>
    )
  ]
});

export const EveryState = meta.story({});

EveryState.test("Keeps the order of the server in one table, a body for each state", async ({ canvas }) => {
  const [, ...groups] = canvas.getAllByRole("rowgroup");

  await expect(canvas.getAllByRole("table")).toHaveLength(1);
  await expect(groups.map((group) => group.querySelectorAll("tr").length)).toEqual([4, 2, 3, 1, 3]);
  await expect(canvas.getAllByRole("row")[1]).toHaveTextContent(
    /Filter invoices by date.*Foreman.*store.*Build.*12 min/
  );
  await expect(canvas.getAllByRole("row")[4]).toHaveTextContent(/Gate on a fresh main branch.*Guard.*Checking.*\d+ s/);
});

EveryState.test("A run that waits for an answer or a limit counts no time", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /A change of a removed task/ })).toHaveTextContent(
    /Waiting for an answer$/
  );
  await expect(canvas.getByRole("row", { name: /Test the CSV export/ })).toHaveTextContent(/Waiting for the limit$/);
});

EveryState.test("Only work that waits and has not begun has a handle", async ({ canvas }) => {
  await expect(canvas.getAllByRole("button", { name: /^Move: / }).map((handle) => handle.ariaLabel)).toEqual([
    "Move: Security alerts, store",
    "Move: Dead code, store",
    "Move: Validate the contact form, store"
  ]);
  await expect(canvas.queryByRole("button", { name: "Restore order" })).not.toBeInTheDocument();
});

EveryState.test("Names a priority only where it is known", async ({ canvas }) => {
  await expect(
    canvas.getByRole("row", { name: /^(?!.*(priority|Recurring)).*A change of a removed task/ })
  ).toBeVisible();
  await expect(canvas.getByRole("row", { name: /Recurring work.*Dead code/ })).toBeVisible();
});

EveryState.test("Says why work waits, whatever the limit", async ({ canvas, userEvent }) => {
  const [budget, reviews, check, routine, task] = canvas.getAllByText("In the queue");
  const reasons = [
    [budget, "The daily budget is used up."],
    [reviews, "As many changes of this project as the limit allows already wait for your decision."],
    [routine, "No agent can do it."],
    [task, "This project already has as many runs under way as its limit allows."]
  ] as const;
  for (const [badge, reason] of reasons) {
    await userEvent.hover(badge as HTMLElement);
    await expect(await screen.findByRole("tooltip", { name: reason })).toBeInTheDocument();
    await userEvent.unhover(badge as HTMLElement);
  }
  await expect(check).not.toHaveAttribute("tabindex");
});

EveryState.test("A planned check says when, and never an hour that has passed", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /Red CI on the main branch/ })).toHaveTextContent(/soon/);
  await expect(canvas.getByRole("row", { name: /Waiting Dependabot PRs/ })).toHaveTextContent(/21:52/);
  await expect(canvas.getByRole("row", { name: /Outdated agent names/ })).toHaveTextContent(/tomorrow 06:00/);
});

EveryState.test("Only planned checks go to the queue", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getAllByRole("button", { name: /^To the queue/ })).toHaveLength(3);
  await userEvent.click(canvas.getByRole("button", { name: "To the queue: Red CI on the main branch, shop" }));
  await expect(args.onQueue).toHaveBeenCalledWith({ kind: "ci", projectId: "shop" });
});

EveryState.test("Work on hold has the button that helps", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Change lines: Shortcuts" })).toBeVisible();
});

EveryState.test(
  "The Tab key stops only where there is something to open, do or read",
  async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: "Filter invoices by date" })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: "A change of a removed task" })).toHaveFocus();
  }
);

export const Phone = meta.story({ globals: { viewport: { value: "mobile1" } } });

Phone.test("What does not fit is under the name, with the reason in full", async ({ canvas }) => {
  await expect(
    canvas.getByRole("row", { name: /contact form Foreman, store This project already has as many runs under way/ })
  ).toBeVisible();
  await expect(
    canvas.getByRole("row", { name: /Sent back Foreman, store, In the queue The daily budget/ })
  ).toBeVisible();
  await expect(canvas.getByText("No agent can do it.")).toBeVisible();
});

Phone.test("The first column has the state, or the handle of what can be moved", async ({ canvas }) => {
  await expect(canvas.getAllByRole("img", { name: "In the queue" })).toHaveLength(2);
  await expect(canvas.getAllByRole("button", { name: /^Move: / })).toHaveLength(3);
});

Phone.test("The link of the row does not cover the handle", async ({ canvas }) => {
  const handle = canvas.getByRole("button", { name: "Move: Dead code, store" });
  handle.scrollIntoView({ block: "center" });
  const { x, y, width, height } = handle.getBoundingClientRect();

  await expect(handle).toContainElement(document.elementFromPoint(x + width / 2, y + height / 2) as HTMLElement);
});

export const Queueing = meta.story({ args: { order: orderOf(PLANNED), queueing: { kind: "ci", projectId: "shop" } } });

Queueing.test("Only the button just used is off", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: /Red CI/ })).toBeDisabled();
  await expect(canvas.getByRole("button", { name: /Dependabot/ })).toBeEnabled();
});

export const FactoryOff = meta.story({
  args: {
    isFactoryOn: false,
    order: orderOf([
      check("gate", "Gate on a fresh main branch", { startedAt: ago(200), state: "working" }),
      workItem({
        key: "run:sent-back",
        reason: "runs",
        runId: "sent-back",
        runStatus: "waiting-slot",
        title: "Sent back"
      }),
      check("security", "Security alerts"),
      workItem({ reason: "factory-off", taskId: "form", title: "Validate the contact form" }),
      ...PLANNED
    ])
  }
});

FactoryOff.test("Says what does not start and leads to the switch", async ({ canvas }) => {
  await expect(canvas.getByText("The factory is off")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Go to the Foreman" })).toHaveAttribute("href", "/team/foreman");
  await expect(canvas.getByRole("row", { name: /Validate the contact form/ })).toHaveTextContent(/Factory off/);
});

FactoryOff.test("The Guard and a run that has begun go on", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /Security alerts/ })).toHaveTextContent(/In the queue/);
  await expect(canvas.getByRole("row", { name: /Sent back/ })).toHaveTextContent(/In the queue/);
});

export const Pinned = meta.story({ args: { order: orderOf(PINNED) } });

Pinned.test("A fixed row loses its own pin, all of them lose it together", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getAllByRole("button", { name: /^Unpin: / })).toHaveLength(2);
  await userEvent.click(canvas.getByRole("button", { name: "Unpin: Validate the contact form, store" }));
  await expect(args.order.onUnpin).toHaveBeenCalledWith("task:form");

  await userEvent.click(canvas.getByRole("button", { name: "Restore order" }));
  await expect(args.order.onRestore).toHaveBeenCalledOnce();
});

export const PinnedOnHold = meta.story({ args: { order: orderOf(PINNED.slice(-1)) } });

PinnedOnHold.test("The order can be restored while the only fixed work is on hold", async ({ canvas }) => {
  await expect(canvas.queryByRole("button", { name: /^Unpin: / })).not.toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Restore order" })).toBeVisible();
});

export const Nothing = meta.story({ args: { order: orderOf([]) } });

Nothing.test("Says so", async ({ canvas }) => {
  await expect(canvas.getByText("Nothing is waiting")).toBeVisible();
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
});
