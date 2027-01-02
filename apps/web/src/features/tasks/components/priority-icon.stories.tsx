import { expect, screen } from "storybook/test";
import preview from "#.storybook/preview";

import { PriorityIcon } from "./priority-icon";

const meta = preview.meta({
  component: PriorityIcon
});

export const High = meta.story({ args: { priority: "high" } });

High.test("Shows its name on hover only", async ({ canvas, userEvent }) => {
  await expect(screen.queryByText("High priority")).not.toBeInTheDocument();
  await userEvent.hover(canvas.getByRole("img", { name: "High priority" }));
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("High priority");
});

High.test("Shows its name on focus", async ({ canvas, userEvent }) => {
  await userEvent.tab();
  await expect(canvas.getByRole("img", { name: "High priority" })).toHaveFocus();
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("High priority");
});

export const Medium = meta.story({ args: { priority: "medium" } });

Medium.test("Is named", async ({ canvas }) => {
  await expect(canvas.getByRole("img", { name: "Medium priority" })).toBeVisible();
});

export const Low = meta.story({ args: { priority: "low" } });

Low.test("Is named", async ({ canvas }) => {
  await expect(canvas.getByRole("img", { name: "Low priority" })).toBeVisible();
});

export const Routine = meta.story({ args: { priority: null } });

Routine.test("Is named as recurring work", async ({ canvas }) => {
  await expect(canvas.getByRole("img", { name: "Recurring work" })).toBeVisible();
});

export const InATable = meta.story({ args: { isFocusable: false, priority: "high" } });

InATable.test("Is named, but the Tab key passes it", async ({ canvas, userEvent }) => {
  const icon = canvas.getByRole("img", { name: "High priority" });
  await userEvent.tab();
  await expect(icon).not.toHaveFocus();
  await userEvent.hover(icon);
  await expect(await screen.findByRole("tooltip")).toHaveTextContent("High priority");
});
