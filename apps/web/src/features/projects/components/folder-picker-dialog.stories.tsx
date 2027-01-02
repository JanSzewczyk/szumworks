import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";

import { fakeFolders } from "../test/fake-folders";
import { FolderPickerDialog } from "./folder-picker-dialog";

const meta = preview.meta({
  args: {
    description: "Enter a folder and choose a repository.",
    mode: "repository" as const,
    onChoose: fn(),
    onOpenChange: fn(),
    open: true,
    title: "Choose the repository folder"
  },
  beforeEach: fakeFolders,
  component: FolderPickerDialog,
  decorators: [withQuery]
});

export const Repository = meta.story({});

Repository.test("Opens at the projects folder and gives the chosen repository", async ({ args, userEvent }) => {
  await expect(await screen.findByRole("button", { name: "Choose" })).toBeDisabled();

  await userEvent.click(await screen.findByRole("button", { name: /^blog/ }));
  await userEvent.click(screen.getByRole("button", { name: "Choose ~/Projects/blog" }));

  await expect(args.onChoose).toHaveBeenCalledWith(expect.objectContaining({ path: "/home/jan/Projects/blog" }));
  await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
});

export const Folder = meta.story({ args: { mode: "folder", start: "~", title: "Main projects folder" } });

Folder.test("Gives the folder one is in", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Projects" }));
  await userEvent.click(await screen.findByRole("button", { name: "Choose ~/Projects" }));

  await expect(args.onChoose).toHaveBeenCalledWith({ label: "~/Projects", path: "/home/jan/Projects" });
});

export const Refused = meta.story({
  args: { mode: "folder", onChoose: fn(() => Promise.reject(new Error("There is no such folder"))), start: "~" }
});

Refused.test("Stays open and says why", async ({ args, userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Choose ~" }));

  await expect(await screen.findByText("There is no such folder")).toBeInTheDocument();
  await expect(args.onOpenChange).not.toHaveBeenCalled();
});

export const Gone = meta.story({ args: { start: "/home/jan/gone" } });

Gone.test("Leads home from a folder that is gone", async ({ userEvent }) => {
  await userEvent.click(await screen.findByRole("button", { name: "Go to the home folder" }));

  await expect(await screen.findByRole("button", { name: "Documents" })).toBeInTheDocument();
});
