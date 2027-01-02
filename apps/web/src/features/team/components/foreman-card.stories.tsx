import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { factoryState } from "~/test/factory-story-data";
import { ForemanCard } from "./foreman-card";

const meta = preview.meta({
  args: {
    factory: factoryState(),
    onChange: fn(),
    pending: false,
    project: { enabled: true, lines: { ...DEFAULT_LINES, maintenance: { enabled: true, level: 1 } } }
  },
  component: ForemanCard,
  decorators: [withRouter]
});

export const Serving = meta.story({});

Serving.test("Switches one line on and keeps the others", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "New features" }));
  await expect(args.onChange).toHaveBeenCalledWith({
    enabled: true,
    lines: { discovery: false, features: true, maintenance: true }
  });
});

export const FactoryOff = meta.story({ args: { factory: factoryState({ enabled: false }) } });

FactoryOff.test("Says that nothing starts by itself", async ({ canvas }) => {
  await expect(canvas.getByText(/nothing starts by itself/)).toBeVisible();
  for (const link of canvas.getAllByRole("link", { name: "Foreman" })) {
    await expect(link).toHaveAttribute("href", "/team/foreman");
  }
});

export const ProjectOff = meta.story({ args: { project: { enabled: false, lines: DEFAULT_LINES } } });

ProjectOff.test("Says what happens to runs under way and locks the lines", async ({ canvas }) => {
  await expect(canvas.getByText(/Runs under way finish/)).toBeVisible();
  await expect(canvas.getByRole("switch", { name: "Maintenance" })).toBeDisabled();
});
