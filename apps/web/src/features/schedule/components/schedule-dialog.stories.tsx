import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check, member, routine } from "../test/story-data";
import { ScheduleDialog } from "./schedule-dialog";

const meta = preview.meta({
  args: {
    checks: [check("security"), check("ci", { enabled: false })],
    members: [member("dev", "Developer", "developer")],
    onAddHunter: fn(),
    onConfigureCheck: fn(),
    onConfigureRoutine: fn(),
    pending: false,
    project: { name: "store" },
    routines: [routine("dependencies", { enabled: true }), routine("dev-tools")]
  },
  component: ScheduleDialog,
  decorators: [withRouter]
});

export const Closed = meta.story({});

Closed.test("Closes with the button that says it is done", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change schedule" }));
  const dialog = await screen.findByRole("dialog", { name: "Schedule of store" });
  await waitFor(() => expect(dialog).toBeVisible());
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

export const Open = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change schedule" }));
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

Open.test("Saves a frequency chosen for a routine", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("combobox", { name: "Frequency: Dependency updates, store" }));
  await userEvent.click(await screen.findByRole("option", { name: "Monthly" }));
  await expect(args.onConfigureRoutine).toHaveBeenCalledWith(expect.objectContaining({ kind: "dependencies" }), {
    enabled: true,
    intervalDays: 30,
    memberId: null
  });
});

Open.test("Keeps the choices of what is off closed", async () => {
  await expect(screen.getByRole("combobox", { name: "Frequency: Red CI on the main branch, store" })).toBeDisabled();
  await expect(screen.getByRole("combobox", { name: "Who: Tool patches, store" })).toBeDisabled();
});
