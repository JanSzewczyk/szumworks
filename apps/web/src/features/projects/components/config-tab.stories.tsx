import { type Project, type ProjectInput, ProjectInputSchema } from "@szumworks/shared/schemas/project";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import type { ProjectChange } from "../schemas/project-form-values";
import { project } from "../test/story-data";
import { ConfigTab } from "./config-tab";

const PROJECT = project({
  env: { SKIP_ENV_VALIDATION: "true" },
  lines: {
    discovery: { enabled: false, level: 0 },
    features: { enabled: true, level: 0 },
    maintenance: { enabled: true, level: 1 }
  },
  startCommand: "npm run dev"
});

/** What the server would store: the change applied to the project as it is. */
function saved(change: unknown): ProjectInput {
  return (change as ProjectChange)(ProjectInputSchema.parse(PROJECT));
}

const meta = preview.meta({
  args: {
    autonomy: null,
    describedOnGitHub: false,
    onRescan: fn(),
    onSave: fn(() => Promise.resolve()),
    project: PROJECT
  },
  component: ConfigTab
});

export const Configured = meta.story({});

Configured.test("Shows the settings and what each line does", async ({ canvas }) => {
  await expect(canvas.getByText("npm run dev")).toBeVisible();
  await expect(canvas.getByText("SKIP_ENV_VALIDATION=true")).toBeVisible();
  await expect(canvas.getByText("TypeScript, whole repository")).toBeVisible();
  await expect(canvas.getByText("Prepares the change")).toBeVisible();
  await expect(canvas.getByText("Reads and reports")).toBeVisible();
  await expect(canvas.getByText("Off")).toBeVisible();
});

Configured.test("Saves the repository fields over the project", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change repository" }));
  await screen.findByRole("dialog");

  await userEvent.type(screen.getByRole("textbox", { name: "Description" }), "The shop of Acme.");
  await userEvent.click(screen.getByRole("button", { name: "Add variable" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Variable name 2" }), "TZ");
  await userEvent.type(screen.getByRole("textbox", { name: "Variable value 2" }), "UTC");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(saved(mocked(args.onSave).mock.lastCall?.[0])).toEqual({
    ...ProjectInputSchema.parse(PROJECT),
    description: "The shop of Acme.",
    env: { SKIP_ENV_VALIDATION: "true", TZ: "UTC" }
  });
});

Configured.test("Edits the commands of a module", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change modules" }));
  await screen.findByRole("dialog");

  await userEvent.click(screen.getByRole("button", { name: "Remove command 1" }));
  await userEvent.click(screen.getByRole("button", { name: "Add command" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Command 2, web" }), "npm run build");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(saved(mocked(args.onSave).mock.lastCall?.[0]).modules[0]?.gateCommands).toEqual([
    "npm run test",
    "npm run build"
  ]);
});

Configured.test("Switches a line off and keeps its level", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change lines" }));
  await screen.findByRole("dialog");
  /** Every line has one; maintenance is the first. */
  const [off] = screen.getAllByRole("radio", { name: "Off" }) as [HTMLElement];

  await userEvent.click(off);
  /** Clicking the chosen one again leaves it chosen. */
  await userEvent.click(off);
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await expect(saved(mocked(args.onSave).mock.lastCall?.[0]).lines.maintenance).toEqual({ enabled: false, level: 1 });
});

Configured.test("Drops what was typed when cancelled", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change repository" }));
  await userEvent.type(await screen.findByRole("textbox", { name: "Description" }), "Draft");
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  await userEvent.click(canvas.getByRole("button", { name: "Change repository" }));

  await expect(await screen.findByRole("textbox", { name: "Description" })).toHaveValue("");
  await expect(args.onSave).not.toHaveBeenCalled();
});

export const Refused = meta.story({ args: { onSave: fn(() => Promise.reject(new Error("Not a Git repository"))) } });

Refused.test("Stays open and says why saving failed", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change repository" }));
  await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("Not a Git repository");
  await expect(screen.getByRole("dialog")).toBeInTheDocument();
});

export const FolderMissing = meta.story({ args: { project: project({ folderState: "missing" }) } });

FolderMissing.test("Cannot be scanned again, and the folder can still be changed", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Scan again" })).toBeDisabled();
  await expect(canvas.getByRole("button", { name: "Change repository" })).toBeEnabled();
});

export const DescribedOnGitHub = meta.story({ args: { describedOnGitHub: true } });

DescribedOnGitHub.test("Says where the description comes from", async ({ canvas }) => {
  await expect(canvas.getByText("From GitHub")).toBeVisible();
});

const MODULES = [
  { ...project().modules[0], name: "web", path: "apps/web" },
  { ...project().modules[0], name: "ui", path: "packages/ui" }
] as Project["modules"];

export const SeveralModules = meta.story({ args: { project: project({ modules: MODULES }) } });

SeveralModules.test("Chooses what a module depends on", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change modules" }));
  await userEvent.click(await screen.findByRole("checkbox", { name: "ui" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const change = mocked(args.onSave).mock.lastCall?.[0] as ProjectChange;
  const input = change(ProjectInputSchema.parse(project({ modules: MODULES })));
  await expect(input.modules.map((module) => module.dependsOn)).toEqual([["packages/ui"], []]);
});

const [WEB] = PROJECT.modules;

export const ManyModules = meta.story({
  args: {
    project: project({
      modules: WEB ? ["web", "api", "docs"].map((name) => ({ ...WEB, name, path: `apps/${name}` })) : []
    })
  }
});

ManyModules.test("Removes the first and the last module", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Change modules" }));
  await userEvent.click(await screen.findByRole("button", { name: "Remove module web" }));
  await userEvent.click(screen.getByRole("button", { name: "Remove module docs" }));

  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(args.onSave).toHaveBeenCalledOnce());
  const result = saved(mocked(args.onSave).mock.lastCall?.[0]);
  await expect(result.modules.map((module) => module.path)).toEqual(["apps/api"]);
});
