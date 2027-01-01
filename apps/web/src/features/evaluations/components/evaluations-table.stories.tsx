import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";
import { evaluation } from "../test/story-data";
import { EvaluationsTable } from "./evaluations-table";

const meta = preview.meta({
  args: { evaluations: [evaluation()] },
  component: EvaluationsTable,
  decorators: [withRouter]
});

export const Running = meta.story({});

Running.test("Shows how far it is and what it has spent", async ({ canvas }) => {
  await expect(canvas.getByRole("progressbar", { name: "4 of 8 trials" })).toBeVisible();
  await expect(canvas.getByText("$1.25 of $5.00")).toBeVisible();
});

export const None = meta.story({ args: { evaluations: [] } });
