import { FLOWS } from "@szumworks/shared/flow";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { FlowsPage } from "./flows-page";

const meta = preview.meta({ component: FlowsPage });

export const Flows = meta.story({});

Flows.test("Shows the steps the engine executes, in its order", async ({ canvas }) => {
  const [, ...rows] = canvas.getAllByRole("row");
  await expect(rows).toHaveLength(FLOWS.feature.length);
  await expect(rows[1]).toHaveTextContent("SpecificationArchitect");
  await expect(rows.at(-1)).toHaveTextContent("Back to: Plan");
});

Flows.test("Opens another flow", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "A change across modules" }));
  const gate = await canvas.findByRole("row", { name: /^Module gate/ });
  await expect(gate).toHaveTextContent("In each module, one after another");
  await expect(gate).toHaveTextContent("Back to: Fixes");
});
