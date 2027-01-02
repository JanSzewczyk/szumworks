import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { activity, NOW, overview, project } from "../test/story-data";
import { ProjectsTable } from "./projects-table";

const PROJECTS = [
  project({ status: "needs-fix" }),
  project({ id: "lens", name: "lens", pathLabel: "~/projects/lens" }),
  project({ id: "fresh", name: "fresh", pathLabel: "~/projects/fresh", status: "unchecked" })
];

const meta = preview.meta({
  args: {
    now: NOW,
    overview: overview([
      activity(),
      activity({
        events: [],
        gateStartedAt: new Date(NOW.getTime() - 88_000).toISOString(),
        projectId: "lens"
      }),
      activity({ checks: [], commits: null, events: [], projectId: "fresh", tasks: [] })
    ]),
    projects: PROJECTS,
    renderActions: fn(() => null)
  },
  component: ProjectsTable,
  decorators: [withRouter]
});

export const Several = meta.story({});

Several.test("Says what happened last in each project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "store" })).toHaveAttribute("href", "/projects/store");
  await expect(canvas.getByText("today at 11:22")).toBeVisible();
  await expect(canvas.getByText("Gate running")).toBeVisible();
  await expect(canvas.getByText("for 1 min 28 s")).toBeVisible();
  await expect(canvas.getByText("Checking")).toBeVisible();
  await expect(canvas.getByText("Nothing yet")).toBeVisible();
});

Several.test("Starts with the project that moved last", async ({ canvas }) => {
  const names = canvas.getAllByRole("link").map((link) => link.textContent);
  await expect(names).toEqual(["lens", "store", "fresh"]);
});

export const Commit = meta.story({
  args: {
    overview: overview([activity({ events: [activity().events[1] as never] })]),
    projects: [project()]
  }
});

Commit.test("Names the branch of a commit", async ({ canvas }) => {
  await expect(canvas.getByText("Commit on main")).toBeVisible();
});
