import { FLOWS } from "@szumworks/shared/constants/flow";
import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { expect, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { withRouter } from "#.storybook/with-router";

import { FlowsPage } from "./flows-page";

const content = builtInContent(RunFlow.TASK);
const builtIn = Object.values(RunFlow).map(
  (flow): EditedFlow => ({ flow, versions: [{ content: builtInContent(flow), createdAt: null, version: 1 }] })
);
const edited = builtIn.map((item): EditedFlow => {
  const steps = content.steps.filter(({ kind }) => kind !== "tests");
  const newest = { content: { maxFixRounds: 2, steps }, createdAt: "2026-03-02T10:00:00.000Z", version: 2 };
  return item.flow === RunFlow.TASK ? { ...item, versions: [newest, ...item.versions] } : item;
});

const meta = preview.meta({ args: { flows: builtIn }, component: FlowsPage, decorators: [withQuery, withRouter] });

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

Flows.test("Edits only the steps that do not protect the user", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "A change across modules" }));
  await canvas.findByRole("row", { name: /^Module gate/ });
  await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeDisabled();
  await expect(canvas.queryByRole("button", { name: /^Remove step: (Gate|Your decision|Publishing)/ })).toBeNull();
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: App check" }));
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeEnabled();
  await userEvent.click(canvas.getByRole("button", { name: "Add a step: App check" }));
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeDisabled();
});

export const Edited = meta.story({ args: { flows: edited } });

Edited.test("Shows an earlier version before it is restored", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Task" }));
  await expect(await canvas.findByText("Rounds of fixes: 2")).toBeInTheDocument();
  await expect(canvas.queryByRole("row", { name: /^Tests/ })).toBeNull();
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: "1, built in" }));
  await expect(await canvas.findByRole("row", { name: /^Tests/ })).toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Restore this version" })).toBeInTheDocument();
});
