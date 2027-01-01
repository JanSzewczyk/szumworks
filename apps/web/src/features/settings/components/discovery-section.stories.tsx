import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { DiscoverySettingsView } from "./discovery-section";

const meta = preview.meta({
  args: {
    names: { store: "store" },
    onSave: fn(),
    projects: [{ done: 1, notesFolder: "", projectId: "store", proposals: 3 }],
    saving: null
  },
  component: DiscoverySettingsView
});

export const WithoutNotes = meta.story({});

WithoutNotes.test("Saves the folder of one project", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByRole("button", { name: "Save folder" })).toBeDisabled();
  await userEvent.type(canvas.getByRole("textbox", { name: "Notes folder: store" }), "/notes/store");
  await userEvent.click(canvas.getByRole("button", { name: "Save folder" }));
  await expect(args.onSave).toHaveBeenCalledWith("store", "/notes/store");
});

export const Refused = meta.story({
  args: { saving: { error: "There is no such folder.", pending: false, projectId: "store" } }
});
