import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { ForemanHeader } from "./foreman-header";

const meta = preview.meta({
  args: { enabled: true, onSwitch: fn(), pending: false },
  component: ForemanHeader
});

export const On = meta.story({});

On.test("Switches the factory off", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("Factory on")).toBeVisible();
  await userEvent.click(canvas.getByRole("switch", { name: "Factory" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);
});

export const Off = meta.story({ args: { enabled: false } });

Off.test("Switches the factory on", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("Factory off")).toBeVisible();
  await userEvent.click(canvas.getByRole("switch", { name: "Factory" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(true);
});

export const Pending = meta.story({ args: { pending: true } });

Pending.test("Waits for the server", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Factory" })).toBeDisabled();
});
