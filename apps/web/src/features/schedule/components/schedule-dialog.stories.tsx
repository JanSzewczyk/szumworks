import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check } from "../test/story-data";
import { ScheduleDialog } from "./schedule-dialog";

const meta = preview.meta({
  args: {
    checks: [check("security"), check("ci", { enabled: false })],
    onConfigureCheck: fn(),
    project: { name: "store" }
  },
  component: ScheduleDialog,
  decorators: [withRouter]
});

export const Closed = meta.story({});

Closed.test("Closes with the button that says it is done", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change checks of store" }));
  const dialog = await screen.findByRole("dialog", { name: "Checks of store" });
  await waitFor(() => expect(dialog).toBeVisible());
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

export const Open = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change checks of store" }));
    const dialog = await screen.findByRole("dialog");
    /** It fades in. */
    await waitFor(() => expect(dialog).toBeVisible());
  }
});

Open.test("Saves a switched check with its frequency", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Enabled: Red CI on the main branch, store" }));
  await expect(args.onConfigureCheck).toHaveBeenCalledWith(expect.objectContaining({ kind: "ci" }), {
    enabled: true,
    intervalMinutes: 60
  });
});

Open.test("Saves a chosen frequency", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("combobox", { name: "Frequency: Security alerts, store" }));
  await userEvent.click(await screen.findByRole("option", { name: "Every hour" }));
  await expect(args.onConfigureCheck).toHaveBeenCalledWith(expect.objectContaining({ kind: "security" }), {
    enabled: true,
    intervalMinutes: 60
  });
});

Open.test("Keeps the choices of what is off closed", async () => {
  await expect(screen.getByRole("combobox", { name: "Frequency: Red CI on the main branch, store" })).toBeDisabled();
});
