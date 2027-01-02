import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { template } from "../test/story-data";
import { RemoveAgentDialog } from "./remove-agent-dialog";

const meta = preview.meta({
  args: {
    agent: template("Web developer", "developer"),
    error: null,
    isOpen: true,
    isPending: false,
    onOpenChange: fn(),
    onRemove: fn(),
    returnFocusRef: { current: null }
  },
  component: RemoveAgentDialog
});

export const Unused = meta.story({});

Unused.test("Asks before removing and stays open until the server answers", async ({ args, userEvent }) => {
  const dialog = await screen.findByRole("alertdialog", { name: "Remove Web developer?" });
  await expect(dialog).toHaveAccessibleDescription("No project uses it. This cannot be undone.");
  await userEvent.click(screen.getByRole("button", { name: "Remove agent" }));
  await expect(args.onRemove).toHaveBeenCalledOnce();
  await expect(args.onOpenChange).not.toHaveBeenCalled();
});

export const InUse = meta.story({
  args: { agent: template("Web developer", "developer", {}, ["store", "blog", "blog"]) }
});

InUse.test("Names the projects that hold it", async () => {
  await expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "It works in: store, blog. Remove it from the teams of these projects first."
  );
  await expect(screen.getByRole("button", { name: "Remove agent" })).toBeDisabled();
  await expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
});

export const BuiltIn = meta.story({
  args: { agent: { ...template("Issue triage", "specialist"), builtin: "triage" } }
});

BuiltIn.test("Says that it can only be edited", async () => {
  await expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "This agent is built in, so it can only be edited."
  );
  await expect(screen.getByRole("button", { name: "Remove agent" })).toBeDisabled();
});

export const Refused = meta.story({ args: { error: "The server does not answer" } });

Refused.test("Shows what the server answered", async () => {
  const alert = await screen.findByRole("alert");
  /** The dialog fades in. */
  await waitFor(() => expect(alert).toBeVisible());
  await expect(alert).toHaveTextContent("The server does not answer");
});
