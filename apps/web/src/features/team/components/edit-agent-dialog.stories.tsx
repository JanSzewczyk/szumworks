import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { catalog, template } from "../test/story-data";
import { EditAgentDialog } from "./edit-agent-dialog";

const AGENT = template("Web developer", "developer", { base: { kind: "agent", ref: "web:developer" }, maxTurns: 90 }, [
  "store",
  "blog"
]);

const meta = preview.meta({
  args: {
    agent: AGENT,
    catalog: catalog("web:developer", "web:tester"),
    isBaseMissing: false,
    limits: DEFAULT_LIMITS,
    onClose: fn(),
    onReturnFocus: fn(),
    onSave: fn(async () => undefined),
    used: []
  },
  component: EditAgentDialog
});

export const Used = meta.story({
  play: async () => {
    /** It fades in. */
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Web developer" })).toBeVisible());
  }
});

Used.test("Names the projects that get the change", async () => {
  await expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
    /^The change goes to the projects: store, blog\./
  );
});

Used.test("Saves what was changed and leaves the rest to the defaults", async ({ args, userEvent }) => {
  const name = screen.getByRole("textbox", { name: "Name" });
  await userEvent.clear(name);
  await userEvent.type(name, "Site developer");
  await userEvent.click(screen.getByRole("switch", { name: "Runs commands" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await expect(args.onSave).toHaveBeenCalledWith({
    ...AGENT.settings,
    name: "Site developer",
    removedPermissions: ["run-commands"]
  });
  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  await expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

Used.test("Says at the field what is wrong", async ({ args, userEvent }) => {
  await userEvent.clear(screen.getByRole("textbox", { name: "Name" }));
  await userEvent.clear(screen.getByRole("textbox", { name: "Turn limit" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("Enter a name")
  );
  await expect(screen.getByRole("textbox", { name: "Turn limit" })).toBeInvalid();
  await expect(screen.getByRole("textbox", { name: "Time limit (min)" })).toBeValid();
  await expect(args.onSave).not.toHaveBeenCalled();
});

Used.test("Takes another base", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Change the base" }));
  await expect(screen.getByRole("tab", { name: "Claude subagent" })).toHaveFocus();
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await expect(screen.getByText("web:tester")).toBeInTheDocument();
  await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Web developer");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await expect(args.onSave).toHaveBeenCalledWith({ ...AGENT.settings, base: { kind: "agent", ref: "web:tester" } });
});

Used.test("Goes back to the base it had", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Change the base" }));
  await userEvent.type(screen.getByRole("combobox"), "tester{Enter}");
  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("tester");
  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  await expect(screen.getByText("web:developer")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

Used.test("Needs a description when it loses its base", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Change the base" }));
  await userEvent.click(screen.getByRole("tab", { name: "Own description" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  const about = screen.getByRole("textbox", { name: "What it is responsible for" });
  await waitFor(() => expect(about).toBeInvalid());
  await expect(args.onSave).not.toHaveBeenCalled();

  await userEvent.type(about, "Builds pages");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await expect(args.onSave).toHaveBeenCalledWith({
    description: "Builds pages",
    maxTurns: 90,
    name: "Web developer",
    role: "developer"
  });
});

Used.test("Another role starts with all its permissions", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Runs commands" }));
  await userEvent.click(screen.getByRole("combobox", { name: "Role" }));
  await userEvent.click(await screen.findByRole("option", { name: "Tester" }));
  await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));

  await expect(args.onSave).toHaveBeenCalledWith({ ...AGENT.settings, role: "tester" });
});

Used.test("Closes at once when nothing was changed", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Runs commands" }));
  await userEvent.click(screen.getByRole("switch", { name: "Runs commands" }));
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

Used.test("Asks before it drops the changes", async ({ args, userEvent }) => {
  const about = screen.getByRole("textbox", { name: "Extra instructions" });
  await userEvent.type(about, "Keep to the patterns");
  await userEvent.keyboard("{Escape}");
  await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
  await waitFor(() => expect(about).toHaveFocus());
  await expect(about).toHaveValue("Keep to the patterns");
  await expect(args.onClose).not.toHaveBeenCalled();

  await userEvent.keyboard("{Escape}");
  await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

Used.test("Stays open with the reason when it was refused", async ({ args, userEvent }) => {
  mocked(args.onSave).mockRejectedValueOnce(new Error("There is no such agent"));
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), " 2");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("There is no such agent");
  await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Web developer 2");
  await expect(args.onClose).not.toHaveBeenCalled();
});

export const WithoutBase = meta.story({
  args: { agent: template("Copy editor", "specialist", { description: "Reads the texts of the app" }) }
});

WithoutBase.test("Says that the description is all it has", async () => {
  await expect(await screen.findByRole("textbox", { name: "What it is responsible for" })).toHaveValue(
    "Reads the texts of the app"
  );
  await expect(screen.getByRole("dialog")).toHaveAccessibleDescription("No project uses it");
});

export const MissingBase = meta.story({ args: { catalog: catalog("app:developer"), isBaseMissing: true } });

MissingBase.test("Says what the base is most likely called now", async () => {
  await expect(await screen.findByText("web:developer")).toBeInTheDocument();
  await expect(screen.getByText(/app:developer/)).toBeInTheDocument();
});
