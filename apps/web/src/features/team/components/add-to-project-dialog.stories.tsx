import type { Project } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";

import { AddToProjectDialog } from "./add-to-project-dialog";

/** Only what the dialog reads of a project. */
function project(id: string, ...modules: Array<string>): Project {
  return { id, modules: modules.map((name) => ({ name, path: `apps/${name}` })), name: id } as Project;
}

const meta = preview.meta({
  args: {
    agent: { name: "Web developer", role: "developer" },
    onAdd: fn(async () => undefined),
    projects: [project("store", "web"), project("blog", "studio", "api"), project("docs", "site", "search")],
    usedIn: ["store"]
  },
  component: AddToProjectDialog
});

export const Open = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add to project" }));
    /** It fades in. */
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Add to project" })).toBeVisible());
  }
});

Open.test("Starts with a project that does not have the agent and adds it there", async ({ args, userEvent }) => {
  await expect(screen.getByRole("combobox", { name: "Project" })).toHaveTextContent("blog");
  await userEvent.click(screen.getByRole("switch", { name: "Default developer within its scope" }));
  await userEvent.click(screen.getByRole("button", { name: "Add to project" }));

  await expect(args.onAdd).toHaveBeenCalledWith({ isDefault: true, projectId: "blog", scope: { kind: "project" } });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

Open.test("Asks for a module when it is not the whole project", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Whole project" }));
  await userEvent.click(screen.getByRole("button", { name: "Add to project" }));
  await expect(await screen.findByRole("alert")).toHaveTextContent("Choose a module");
  await expect(args.onAdd).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("checkbox", { name: "api" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  await userEvent.click(screen.getByRole("button", { name: "Add to project" }));
  await expect(args.onAdd).toHaveBeenCalledWith({
    isDefault: false,
    projectId: "blog",
    scope: { kind: "modules", paths: ["apps/api"] }
  });
});

Open.test("Forgets the modules of the project chosen before", async ({ userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Whole project" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "api" }));

  await userEvent.click(screen.getByRole("combobox", { name: "Project" }));
  await userEvent.click(await screen.findByRole("option", { name: "docs" }));
  await expect(await screen.findByRole("switch", { name: "Whole project" })).toBeChecked();

  /** With one module there is nothing to choose. */
  await userEvent.click(screen.getByRole("combobox", { name: "Project" }));
  await userEvent.click(await screen.findByRole("option", { name: "store (has it already)" }));
  await expect(await screen.findByRole("combobox", { name: "Project" })).toHaveTextContent("store");
  await expect(screen.queryByRole("switch", { name: "Whole project" })).not.toBeInTheDocument();
});

Open.test("Stays open with the reason when it was refused", async ({ args, userEvent }) => {
  mocked(args.onAdd).mockRejectedValueOnce(new Error("There is no such project"));
  await userEvent.click(screen.getByRole("button", { name: "Add to project" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("There is no such project");
  await expect(screen.getByRole("combobox", { name: "Project" })).toHaveTextContent("blog");
});

/** The page knows about the new project before the dialog is told that it was added. */
const answer: { send?(): void } = {};

export const Adding = meta.story({
  render: function Page(args) {
    const [usedIn, setUsedIn] = React.useState(args.usedIn);
    return (
      <AddToProjectDialog
        {...args}
        onAdd={({ projectId }) => {
          setUsedIn([...usedIn, projectId]);
          return new Promise<void>((resolve) => {
            answer.send = resolve;
          });
        }}
        usedIn={usedIn}
      />
    );
  }
});

Adding.test("Does not say that the project has the agent already", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Add to project" }));
  await userEvent.click(await screen.findByRole("button", { name: "Add to project" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled());
  await expect(screen.getByRole("combobox", { name: "Project" })).toHaveTextContent(/^blog$/);

  answer.send?.();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await userEvent.click(canvas.getByRole("button", { name: "Add to project" }));
  await expect(await screen.findByRole("combobox", { name: "Project" })).toHaveTextContent(/^docs$/);
});

export const Reviewer = meta.story({ args: { agent: { name: "Web reviewer", role: "reviewer" } } });

Reviewer.test("Only a developer can be the default one", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Add to project" }));
  await expect(await screen.findByRole("combobox", { name: "Project" })).toBeInTheDocument();
  await expect(screen.queryByRole("switch", { name: /Default developer/ })).not.toBeInTheDocument();
});
