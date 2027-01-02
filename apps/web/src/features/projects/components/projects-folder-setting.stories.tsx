import { Button } from "@szum-tech/design-system";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { projectsFolder } from "../test/folder-data";
import { ProjectsFolderRow } from "./projects-folder-setting";

const meta = preview.meta({
  args: {
    children: (
      <Button size="sm" variant="outline">
        Change
      </Button>
    ),
    data: projectsFolder(),
    error: null
  },
  component: ProjectsFolderRow
});

export const Chosen = meta.story({});

Chosen.test("Counts what the folder holds and what is added", async ({ canvas }) => {
  await expect(canvas.getByText("~/Projects")).toBeVisible();
  await expect(canvas.getByText("4 repositories, 1 added")).toBeVisible();
});

export const NotSet = meta.story({
  args: { data: projectsFolder({ added: 0, folder: null, repositories: [] }) }
});

NotSet.test("Says none is set", async ({ canvas }) => {
  await expect(canvas.getByText("Not set")).toBeVisible();
});

export const Missing = meta.story({ args: { data: projectsFolder({ added: 0, missing: true, repositories: [] }) } });

Missing.test("Says the folder is gone", async ({ canvas }) => {
  await expect(canvas.getByText("This folder is gone")).toBeVisible();
});

export const Loading = meta.story({ args: { data: undefined } });

export const Failed = meta.story({ args: { data: undefined, error: "The server did not answer" } });
