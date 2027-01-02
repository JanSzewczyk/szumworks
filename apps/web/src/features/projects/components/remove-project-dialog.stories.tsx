import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { RemoveProjectDialog } from "./remove-project-dialog";

const meta = preview.meta({
  args: {
    blocked: false,
    error: null,
    gateRunning: false,
    name: "store",
    onOpenChange: fn(),
    onRemove: fn(),
    open: true,
    pending: false,
    projectId: "store"
  },
  component: RemoveProjectDialog,
  decorators: [withRouter]
});

export const Confirmation = meta.story({});

Confirmation.test("Asks before removing and stays open until the server answers", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Remove project" }));
  await expect(args.onRemove).toHaveBeenCalledOnce();
  await expect(args.onOpenChange).not.toHaveBeenCalled();
});

export const OpenRun = meta.story({ args: { blocked: true } });

OpenRun.test("Says why it cannot be removed and leads to the runs", async () => {
  const message = await screen.findByText(/has an open run/);
  /** The dialog fades in. */
  await waitFor(() => expect(message).toBeVisible());
  await expect(screen.getByRole("button", { name: "Remove project" })).toBeDisabled();
  await expect(screen.getByRole("link", { name: "View runs" })).toHaveAttribute("href", "/runs?projectId=store");
});

export const WaitingForGate = meta.story({ args: { gateRunning: true, pending: true } });

WaitingForGate.test("Holds the dialog while the gate finishes", async ({ args, userEvent }) => {
  const message = await screen.findByText(/disappears when it ends/);
  /** The dialog fades in. */
  await waitFor(() => expect(message).toBeVisible());
  await expect(screen.getByRole("button", { name: "Removing" })).toBeDisabled();
  await expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await userEvent.keyboard("{Escape}");
  await expect(args.onOpenChange).not.toHaveBeenCalled();
});

export const Refused = meta.story({ args: { error: "The project has an open run" } });

Refused.test("Shows what the server answered", async () => {
  await expect(await screen.findByRole("alert")).toHaveTextContent("The project has an open run");
});
