import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { LimitsForm } from "./limits-form";

const meta = preview.meta({
  args: { limits: DEFAULT_FACTORY_LIMITS, onSave: fn(async () => undefined), suggestedBudgetUsd: null },
  component: LimitsForm
});

export const WithoutABudget = meta.story({});

WithoutABudget.test("Saves the limits with a budget", async ({ args, canvas, userEvent }) => {
  const runs = canvas.getByRole("textbox", { name: "Runs at once in the whole factory" });
  await userEvent.clear(runs);
  await userEvent.type(runs, "3");
  await userEvent.type(canvas.getByRole("textbox", { name: "Daily budget (USD)" }), "2,5");
  await userEvent.click(canvas.getByRole("button", { name: "Save limits" }));
  await expect(args.onSave).toHaveBeenCalledWith({ ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd: 2.5, maxRuns: 3 });
});

WithoutABudget.test("Shows an error at its field", async ({ args, canvas, userEvent }) => {
  const budget = canvas.getByRole("textbox", { name: "Daily budget (USD)" });
  await userEvent.type(budget, "a lot");
  await userEvent.click(canvas.getByRole("button", { name: "Save limits" }));
  await expect(await canvas.findByRole("alert")).toBeVisible();
  await expect(budget).toBeInvalid();
  await expect(args.onSave).not.toHaveBeenCalled();
});

export const SuggestedBudget = meta.story({ args: { suggestedBudgetUsd: 12 } });

SuggestedBudget.test("Suggests an amount from the costs so far", async ({ canvas }) => {
  await expect(canvas.getByText(/Suggested from the costs so far: .*12/)).toBeVisible();
});

export const NotSaved = meta.story({
  args: {
    onSave: fn(async () => {
      throw new Error("The server does not respond");
    })
  }
});

NotSaved.test("Says why and keeps what was typed", async ({ canvas, userEvent }) => {
  const budget = canvas.getByRole("textbox", { name: "Daily budget (USD)" });
  await userEvent.type(budget, "10");
  await userEvent.click(canvas.getByRole("button", { name: "Save limits" }));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("The server does not respond");
  await expect(budget).toHaveValue("10");
});
