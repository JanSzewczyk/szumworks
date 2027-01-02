import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check, project } from "../test/story-data";
import { GuardOverview } from "./guard-overview";

const NOW = new Date(2027, 0, 2, 21, 30);
const LAST = { lastRunAt: new Date(2027, 0, 2, 21, 10).toISOString(), outcome: "ok" } as const;
const NEXT = { nextRunAt: new Date(2027, 0, 2, 21, 52).toISOString() };

const WELL = ["store", "shop"].flatMap((projectId) =>
  CHECK_KINDS.map((kind) => check(kind, { ...LAST, ...NEXT, projectId }))
);

const meta = preview.meta({
  args: { checks: WELL, now: NOW, projects: [project("store"), project("shop"), project("blog")] },
  component: GuardOverview,
  decorators: [
    withRouter,
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
      </div>
    )
  ]
});

export const AllWell = meta.story({});

AllWell.test("Says that there are no problems and when the next check is", async ({ canvas }) => {
  await expect(canvas.getByText("No problems")).toBeVisible();
  await expect(canvas.getByText("2 of 3")).toBeVisible();
  await expect(canvas.getByText("21:52")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "See the queue" })).toHaveAttribute("href", "/team?tab=work");
  await expect(canvas.getAllByText("All good")).toHaveLength(2);
});

AllWell.test("A project opens its schedule", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "store" })).toHaveAttribute("href", "/projects/store/schedule");
});

export const Problems = meta.story({
  args: {
    checks: [
      check("names", { ...LAST, message: "Outdated agent names: 1", outcome: "problem" }),
      check("ci", { ...LAST, message: "Red CI on main", outcome: "problem", taskId: "task" }),
      check("security", { ...LAST, message: "gh does not respond", outcome: "unknown", projectId: "shop" }),
      check("gate", { projectId: "blog" })
    ]
  }
});

Problems.test("Puts the most important first", async ({ canvas }) => {
  const rows = canvas.getAllByRole("row").map((row) => row.textContent);

  await expect(rows[1]).toContain("Red CI on the main branch");
  await expect(rows[2]).toContain("Outdated agent names");
});

Problems.test("Leads to the task where there is one", async ({ canvas }) => {
  await expect(canvas.getAllByRole("link", { name: /^Open task/ })).toHaveLength(1);
  await expect(canvas.getByRole("link", { name: "Open task: Red CI on the main branch, store" })).toHaveAttribute(
    "href",
    "/tasks?task=task"
  );
  await expect(canvas.queryByRole("link", { name: "Outdated agent names" })).not.toBeInTheDocument();
});

Problems.test("Shows the worst result of each project", async ({ canvas }) => {
  await expect(canvas.getByText("2 problems")).toBeVisible();
  await expect(canvas.getByText("Could not check")).toBeVisible();
  await expect(canvas.getByText("Not run yet")).toBeVisible();
});

export const ChecksOff = meta.story({ args: { checks: WELL.map((item) => ({ ...item, enabled: false })) } });

ChecksOff.test("Leads to where the guard is switched on", async ({ canvas }) => {
  await expect(canvas.getByText("The Guard checks nothing")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Switch the Guard on in a project" })).toHaveAttribute(
    "href",
    "/team/guard?tab=config"
  );
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
});

export const ProjectsOff = meta.story({
  args: { projects: [project("store", { enabled: false }), project("shop", { enabled: false })] }
});

ProjectsOff.test("Leads to the switches of the projects", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Switch a project on" })).toHaveAttribute(
    "href",
    "/team/foreman?tab=config"
  );
});

export const NoProjects = meta.story({ args: { checks: [], projects: [] } });

NoProjects.test("Leads to adding one", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Add project" })).toHaveAttribute("href", "/projects/new");
});
