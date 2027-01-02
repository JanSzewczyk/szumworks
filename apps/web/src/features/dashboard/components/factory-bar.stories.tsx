import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { factoryState } from "~/test/factory-story-data";
import { FactoryBar } from "./factory-bar";

const meta = preview.meta({
  args: { factory: factoryState() },
  component: FactoryBar,
  decorators: [withRouter]
});

export const On = meta.story({});

On.test("Shows the state and leads to the page that switches it", async ({ canvas }) => {
  await expect(canvas.getByText("Factory on")).toBeVisible();
  await expect(canvas.getByText("$0.420 today")).toBeVisible();
  await expect(canvas.queryByRole("switch")).not.toBeInTheDocument();
  await expect(canvas.getByRole("link", { name: "Go to the Foreman" })).toHaveAttribute("href", "/team/foreman");
});

export const Off = meta.story({ args: { factory: factoryState({ enabled: false }) } });

Off.test("Says what happens to runs under way", async ({ canvas }) => {
  await expect(canvas.getByText("Factory off")).toBeVisible();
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
