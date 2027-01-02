import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { ProjectNotes } from "./improvements-card";

const meta = preview.meta({
  args: {
    discovery: { done: 1, notesFolder: "", projectId: "store", proposals: 3 },
    error: undefined,
    onSave: fn(),
    pending: false
  },
  component: ProjectNotes
});

export const WithoutNotes = meta.story({});

WithoutNotes.test("Saves the folder", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("Proposals of the last 30 days: 3, done: 1.")).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Save folder" })).toBeDisabled();
  await userEvent.type(canvas.getByRole("textbox", { name: "Notes folder" }), "/notes/store");
  await userEvent.click(canvas.getByRole("button", { name: "Save folder" }));
  await expect(args.onSave).toHaveBeenCalledExactlyOnceWith("/notes/store");
});

export const Refused = meta.story({ args: { error: "There is no such folder." } });

Refused.test("Says at the field why the folder was refused", async ({ canvas }) => {
  await expect(canvas.getByRole("textbox", { name: "Notes folder" })).toHaveAccessibleDescription(
    "There is no such folder."
  );
});
