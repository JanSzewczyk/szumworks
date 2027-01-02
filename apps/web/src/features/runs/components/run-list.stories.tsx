import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { run } from "../test/story-data";
import { RunList } from "./run-list";

const PROJECTS = [
  { id: "store", name: "store" },
  { id: "blog", name: "blog" }
] as Array<Project>;

const RUNS: Array<RunSummary> = [{ ...run({ id: "1" }), crew: [], currentStep: null, question: null, workingIds: [] }];

const meta = preview.meta({
  args: { onProjectChange: fn(), projectId: undefined, projects: PROJECTS, runs: RUNS },
  component: RunList,
  decorators: [withRouter]
});

export const AllProjects = meta.story({});

AllProjects.test("Narrows the list to a chosen project", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByRole("link", { name: RUNS[0]?.task.title })).toBeVisible();
  await userEvent.click(canvas.getByRole("combobox", { name: "Project" }));
  await userEvent.click(await screen.findByRole("option", { name: "blog" }));
  await expect(args.onProjectChange).toHaveBeenCalledWith("blog");
});

export const OneProject = meta.story({ args: { projectId: "store" } });

OneProject.test("Goes back to every project", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("combobox", { name: "Project" }));
  await userEvent.click(await screen.findByRole("option", { name: "All" }));
  await expect(args.onProjectChange).toHaveBeenCalledWith(undefined);
});

export const ProjectWithoutRuns = meta.story({ args: { projectId: "blog", runs: [] } });

ProjectWithoutRuns.test("Says the project has none and offers all", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("This project has no runs")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Show all runs" }));
  await expect(args.onProjectChange).toHaveBeenCalledWith(undefined);
});

export const NoRunsAtAll = meta.story({ args: { runs: [] } });

NoRunsAtAll.test("Sends to the tasks", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Go to tasks" })).toHaveAttribute("href", "/tasks");
  await expect(canvas.queryByRole("combobox")).not.toBeInTheDocument();
});
