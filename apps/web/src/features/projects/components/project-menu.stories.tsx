import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";

import { project } from "../test/story-data";
import { ProjectMenu } from "./project-menu";

const meta = preview.meta({
  args: {
    label: "More actions: store",
    onRemove: fn(),
    onSwitch: fn(),
    project: project(),
    switching: false,
    variant: "ghost"
  },
  component: ProjectMenu
});

export const InTheList = meta.story({});

InTheList.test("Switches off and removes, without a scan", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "More actions: store" }));
  await expect(screen.queryByRole("menuitem", { name: "Scan again" })).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole("menuitem", { name: "Switch project off" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);

  await userEvent.click(await canvas.findByRole("button", { name: "More actions: store" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Remove project" }));
  await expect(args.onRemove).toHaveBeenCalledOnce();
});
