import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { factoryState } from "~/test/factory-story-data";
import { FactoryBar } from "./factory-bar";

const meta = preview.meta({
  args: {
    factory: factoryState(),
    onSwitch: fn(),
    pending: false
  },
  component: FactoryBar,
  decorators: [withRouter]
});

export const On = meta.story({});

On.test("Switches the factory off", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Factory" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);
});

On.test("Offers to set a budget while there is none", async ({ canvas }) => {
  await expect(canvas.getByText("$0.420 today")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Set a budget" })).toBeVisible();
});

export const Off = meta.story({ args: { factory: factoryState({ enabled: false }) } });

Off.test("Says what happens to runs under way", async ({ canvas }) => {
  await expect(canvas.getByText(/Runs under way finish and wait for your decision/)).toBeVisible();
});

export const WithBudget = meta.story({
  args: {
    factory: factoryState({ limits: { ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd: 5 }, spentTodayUsd: 1.2 })
  }
});

WithBudget.test("Shows the cost of the day against the budget", async ({ canvas }) => {
  await expect(canvas.getByText("$1.20 of $5.00 today")).toBeVisible();
});
