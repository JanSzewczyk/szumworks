import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { catalog, entry } from "../test/story-data";
import { AddAgentDialog } from "./add-agent-dialog";

const CATALOG = {
  ...catalog(),
  entries: [
    entry("web:developer", { description: "Writes the code. NOT for tests (use tester).", tools: "Read, Edit" }),
    entry("web:tester", { description: "Writes the tests.", model: "haiku" }),
    entry("qa:engineer", { description: "Checks the running app.", model: "opus" }),
    entry("web:stories", { description: "Writes stories.", kind: "skill" }),
    entry("notes", { description: "Takes notes.", kind: "skill", origin: "~/.claude" })
  ]
};

const meta = preview.meta({
  args: {
    catalog: CATALOG,
    limits: DEFAULT_LIMITS,
    onClose: fn(),
    onReturnFocus: fn(),
    onSave: fn(async () => undefined),
    used: [{ kind: "agent", ref: "web:developer" }]
  },
  component: AddAgentDialog
});

export const Default = meta.story({
  play: async () => {
    /** It fades in. */
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Add agent" })).toBeVisible());
  }
});

Default.test("Groups the subagents by plugin and marks the ones in the team", async () => {
  await expect(screen.getByRole("group", { name: "qa" })).toHaveTextContent("engineer");
  await expect(screen.getByRole("option", { name: /^developer/ })).toHaveTextContent("In the team");
  await expect(screen.getByRole("option", { name: /^tester/ })).not.toHaveTextContent("In the team");
});

Default.test("Adds an agent made from a subagent", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await expect(screen.getByRole("heading", { name: "tester" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));

  await expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Base: web:tester");
  const name = screen.getByRole("textbox", { name: "Name" });
  await expect(name).toHaveFocus();
  await expect(name).toHaveValue("tester");
  await expect(screen.getByRole("combobox", { name: "Model" })).toHaveTextContent("haiku");

  await userEvent.click(screen.getByRole("button", { name: "Add agent" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Role" })).toBeInvalid());
  await expect(screen.getByText("Choose a role", { selector: "[role=alert]" })).toBeVisible();
  await expect(args.onSave).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("combobox", { name: "Role" }));
  await userEvent.click(await screen.findByRole("option", { name: "Tester" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add agent" }));
  await expect(args.onSave).toHaveBeenCalledWith({
    base: { kind: "agent", ref: "web:tester" },
    model: "haiku",
    name: "tester",
    role: "tester"
  });
  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
});

Default.test("Needs a base before the settings", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  const search = screen.getByRole("combobox");
  await waitFor(() => expect(search).toHaveFocus());
  await expect(search).toBeInvalid();
  await expect(screen.queryByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
});

Default.test("Chooses with the keyboard alone", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("combobox"));
  await userEvent.keyboard("tester");
  await expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  /** Another entry mentions it in its description. */
  await userEvent.keyboard("{Enter}");
  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("tester");
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("developer");

  /** The search moves the highlight, and not the choice. */
  await userEvent.keyboard("zzz");
  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("developer");
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await expect(await screen.findByRole("textbox", { name: "Name" })).toHaveValue("developer");
});

Default.test("Goes back without losing what was typed", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.clear(await screen.findByRole("textbox", { name: "Name" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "My tester");
  await userEvent.type(screen.getByRole("textbox", { name: "Extra instructions" }), "Be thorough");
  await userEvent.click(screen.getByRole("button", { name: "Back" }));

  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("tester");
  await userEvent.click(screen.getByRole("option", { name: /^engineer/ }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("My tester");
  await expect(screen.getByRole("textbox", { name: "Extra instructions" })).toHaveValue("Be thorough");
  /** Nobody set the model, so it follows the base. */
  await expect(screen.getByRole("combobox", { name: "Model" })).toHaveTextContent("opus");
});

Default.test("Keeps the choice of every tab", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await userEvent.click(screen.getByRole("tab", { name: "Claude skill" }));
  await expect(screen.getByRole("group", { name: "~/.claude" })).toHaveTextContent("notes");
  await expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: "Claude subagent" }));
  await expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("tester");
});

Default.test("Adds an agent with its own description in one step", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("tab", { name: "Own description" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Editor");
  await userEvent.click(screen.getByRole("combobox", { name: "Role" }));
  await userEvent.click(await screen.findByRole("option", { name: "Reviewer" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add agent" }));
  const about = screen.getByRole("textbox", { name: "What it is responsible for" });
  await waitFor(() => expect(about).toBeInvalid());

  await userEvent.type(about, "Reads the texts");
  await userEvent.click(screen.getByRole("button", { name: "Add agent" }));
  await expect(args.onSave).toHaveBeenCalledWith({ description: "Reads the texts", name: "Editor", role: "reviewer" });
});

Default.test("A base makes the description optional again", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("tab", { name: "Own description" }));
  await userEvent.click(screen.getByRole("button", { name: "Add agent" }));
  await waitFor(() => expect(screen.getByRole("textbox", { name: "What it is responsible for" })).toBeInvalid());
  await userEvent.click(screen.getByRole("tab", { name: "Claude subagent" }));
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await expect(await screen.findByRole("textbox", { name: "Extra instructions" })).toBeValid();
});

Default.test("Adds an agent that runs a command", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("tab", { name: "Command" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Generator");
  await userEvent.click(screen.getByRole("combobox", { name: "Role" }));
  await userEvent.click(await screen.findByRole("option", { name: "Specialist" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add agent" }));
  const command = screen.getByRole("textbox", { name: "Command" });
  await waitFor(() => expect(command).toHaveAccessibleDescription("Enter the command"));

  await userEvent.type(command, "npm run generate");
  await expect(command).toBeValid();
  await userEvent.click(screen.getByRole("button", { name: "Add agent" }));
  await expect(args.onSave).toHaveBeenCalledWith({
    base: { kind: "command", ref: "npm run generate" },
    name: "Generator",
    role: "specialist"
  });
});

Default.test("Closes at once after a look around", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("option", { name: /^tester/ }));
  await userEvent.click(screen.getByRole("tab", { name: "Command" }));
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

Default.test("Asks before it drops what was typed", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("tab", { name: "Command" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Command" }), "npm test");
  await userEvent.click(screen.getByRole("tab", { name: "Claude subagent" }));
  await userEvent.keyboard("{Escape}");
  await expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  await expect(args.onClose).not.toHaveBeenCalled();
});

Default.test("Keeps everything when it was refused", async ({ args, userEvent }) => {
  mocked(args.onSave).mockRejectedValueOnce(new Error("The name is taken"));
  await userEvent.click(screen.getByRole("tab", { name: "Own description" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Editor");
  await userEvent.type(screen.getByRole("textbox", { name: "What it is responsible for" }), "Reads the texts");
  await userEvent.click(screen.getByRole("combobox", { name: "Role" }));
  await userEvent.click(await screen.findByRole("option", { name: "Reviewer" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add agent" }));

  await expect(await screen.findByText("The name is taken")).toBeInTheDocument();
  await expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Editor");
  await expect(args.onClose).not.toHaveBeenCalled();
});

Default.test("Says when nothing matches", async ({ userEvent }) => {
  await userEvent.type(screen.getByRole("combobox"), "zzz");
  await expect(screen.getByText("Nothing matches")).toBeInTheDocument();
});

export const LongCatalog = meta.story({
  args: {
    catalog: {
      ...CATALOG,
      entries: Array.from({ length: 120 }, (_, index) =>
        entry(`plugin-${index % 12}:agent-${index}`, {
          description: "Does one thing and describes it at length. ".repeat(20)
        })
      )
    }
  }
});

LongCatalog.test("Keeps the buttons in sight", async () => {
  const dialog = await screen.findByRole("dialog");
  await expect(screen.getByPlaceholderText("Search 120 subagents")).toBeInTheDocument();
  const button = screen.getByRole("button", { name: "Next" }).getBoundingClientRect();
  await expect(button.bottom).toBeLessThanOrEqual(dialog.getBoundingClientRect().bottom);
  await expect(button.bottom).toBeLessThanOrEqual(window.innerHeight);
});

/** A file with a broken header is not on the list, and says so. */
export const UnreadFiles = meta.story({
  args: { catalog: { ...CATALOG, errors: [{ file: "broken.md", message: "Bad header" }] } }
});

UnreadFiles.test("Says that some files are left out", async () => {
  await expect(await screen.findByText(/^Files that could not be read: 1\./)).toBeInTheDocument();
});

export const EmptyCatalog = meta.story({ args: { catalog: catalog() } });

EmptyCatalog.test("Leaves the agents that need no catalog", async ({ userEvent }) => {
  await expect(await screen.findByText("No Claude subagents")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await expect(await screen.findByText("Choose a base")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: "Own description" }));
  await expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
});
