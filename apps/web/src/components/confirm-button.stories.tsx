import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { ConfirmButton } from "./confirm-button.tsx";

const meta = preview.meta({
  args: {
    description: "The project disappears from Szumworks. Its folder stays on the disk.",
    label: "Delete project",
    onConfirm: fn(),
    title: "Delete this project?"
  },
  component: ConfirmButton,
  parameters: {
    layout: "centered"
  }
});

export const Closed = meta.story({});

Closed.test("Opens a dialog that names the action", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: args.label }));

  const dialog = await screen.findByRole("alertdialog", { name: args.title });
  await expect(dialog).toHaveAccessibleDescription(args.description);
  await expect(args.onConfirm).not.toHaveBeenCalled();
});

Closed.test("Confirming calls onConfirm once", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: args.label }));
  await userEvent.click(await screen.findByRole("button", { name: args.label }));

  await expect(args.onConfirm).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});

Closed.test("Cancelling closes the dialog and confirms nothing", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: args.label }));
  await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  await expect(args.onConfirm).not.toHaveBeenCalled();
});
