import { Button } from "@szum-tech/design-system";
import { expect, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { WorkTable } from "./work-table";

const meta = preview.meta({
  args: {
    entries: [
      {
        end: "12 min",
        key: "working",
        priority: "high",
        projectName: "store",
        runId: "run",
        state: { phase: "working", text: "Build" },
        title: "Filter invoices by date"
      },
      {
        key: "queued",
        priority: null,
        projectName: "store",
        state: { phase: "queued", why: "This project already has a run under way." },
        title: "Dead code"
      },
      {
        end: (
          <Button size="sm" variant="outline">
            Review
          </Button>
        ),
        key: "held",
        priority: "medium",
        projectName: "shop",
        state: { phase: "held", text: "2 changes to decide", waitsForUser: true },
        taskId: "header",
        title: "New page header"
      },
      {
        key: "paused",
        priority: "low",
        projectName: "shop",
        state: { detail: "The branch already exists.", phase: "held", text: "Could not start", waitsForUser: false },
        taskId: "shortcuts",
        title: "Shortcuts"
      },
      {
        key: "planned",
        projectName: "store",
        state: { phase: "planned", text: "today at 21:00" },
        title: "Security alerts"
      },
      {
        key: "problem",
        priority: "high",
        projectName: "store",
        state: { phase: "problem", text: "Red CI on main" },
        taskId: "ci",
        title: "Red CI on the main branch"
      }
    ],
    label: "Work",
    nothing: "Nothing is on hold"
  },
  component: WorkTable,
  decorators: [withRouter]
});

export const EveryState = meta.story({});

EveryState.test("A row opens its run or its task", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Filter invoices by date" })).toHaveAttribute("href", "/runs/run");
  await expect(canvas.getByRole("link", { name: "New page header" })).toHaveAttribute("href", "/tasks?task=header");
  await expect(canvas.queryByRole("link", { name: "Dead code" })).not.toBeInTheDocument();
});

EveryState.test("The link of the row does not cover its button", async ({ canvas }) => {
  const button = canvas.getByRole("button", { name: "Review" });
  button.scrollIntoView({ block: "center" });
  const { x, y, width, height } = button.getBoundingClientRect();

  await expect(document.elementFromPoint(x + width / 2, y + height / 2)).toBe(button);
});

EveryState.test("The reason in the queue shows on hover only", async ({ canvas, userEvent }) => {
  /* Under the name it is for a narrow screen. */
  await expect(canvas.getByText("This project already has a run under way.")).not.toBeVisible();
  await userEvent.hover(canvas.getByText("In the queue"));
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("This project already has a run under way.");
});

EveryState.test("The reason on hold is always visible", async ({ canvas }) => {
  await expect(canvas.getByText("2 changes to decide")).toBeVisible();
  await expect(canvas.getByText("The branch already exists.")).toBeVisible();
});

EveryState.test("Names a priority only where it is known", async ({ canvas }) => {
  await expect(canvas.getAllByRole("img")).toHaveLength(5);
});

EveryState.test("Calls the rows tasks unless told otherwise", async ({ canvas }) => {
  await expect(canvas.getByRole("columnheader", { name: "Task" })).toBeInTheDocument();
});

export const Checks = meta.story({ args: { heading: "Check" } });

Checks.test("Names what the rows are", async ({ canvas }) => {
  await expect(canvas.getByRole("columnheader", { name: "Check" })).toBeInTheDocument();
});

export const Nothing = meta.story({ args: { entries: [] } });

Nothing.test("Says it in the words of its page", async ({ canvas }) => {
  await expect(canvas.getByText("Nothing is on hold")).toBeVisible();
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
});
