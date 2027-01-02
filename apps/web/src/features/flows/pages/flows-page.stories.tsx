import { builtInContent } from "@szumworks/shared/utils/flow";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { withRouter } from "#.storybook/with-router";

import { BUILT_IN, loadFlows, SHORTER, withTask } from "../test/story-data";
import { FlowsPage } from "./flows-page";

const meta = preview.meta({
  beforeEach: () => loadFlows(BUILT_IN),
  component: FlowsPage,
  decorators: [
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
      </div>
    ),
    withQuery,
    withRouter
  ],
  parameters: { layout: "padded" }
});

export const Flows = meta.story({});

Flows.test("Leads to every flow, in two groups", async ({ canvas }) => {
  const tasks = [...canvas.getByRole("list", { name: "Work on tasks" }).querySelectorAll("a")];
  await expect(tasks.map((link) => link.getAttribute("href"))).toEqual([
    "/flows/feature",
    "/flows/modules",
    "/flows/task"
  ]);
  await expect(tasks[2]).toHaveTextContent("9 steps");
  const upkeep = [...canvas.getByRole("list", { name: "Recurring work" }).querySelectorAll("a")];
  await expect(upkeep).toHaveLength(7);
  await expect(upkeep.at(-1)).toHaveTextContent("1 step");
});

Flows.test("Has no badge on the built-in flows", async ({ canvas }) => {
  await expect(canvas.queryByText("Changed")).not.toBeInTheDocument();
});

export const WithChangedFlow = meta.story({ beforeEach: () => loadFlows(withTask(SHORTER)) });

WithChangedFlow.test("Marks the changed flow and counts its own steps", async ({ canvas }) => {
  await expect(canvas.getAllByText("Changed")).toHaveLength(1);
  const task = canvas.getByRole("link", { name: /^Task/ });
  await expect(task).toHaveTextContent("Changed");
  await expect(task).toHaveTextContent("8 steps");
});

/** It has a version of its own that says the same as the built-in one. */
export const WithRestoredFlow = meta.story({
  beforeEach: () => loadFlows(withTask(builtInContent("task"), SHORTER))
});

WithRestoredFlow.test("Does not mark it", async ({ canvas }) => {
  await expect(canvas.queryByText("Changed")).not.toBeInTheDocument();
});

export const Phone = WithChangedFlow.extend({ globals: { viewport: { value: "mobile1" } } });

Phone.test("Shows the whole description in a row that fits", async ({ canvas }) => {
  const text = canvas.getByText(/^On a schedule\. It ends with a pull request that holds/);
  await expect(text.scrollHeight).toBe(text.clientHeight);
  await expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});
