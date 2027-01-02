import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { HOME_LISTING, PROJECTS_LISTING } from "../test/folder-data";
import { FolderBrowser } from "./folder-browser";

const meta = preview.meta({
  args: {
    error: null,
    listing: PROJECTS_LISTING,
    mode: "repository" as const,
    onOpen: fn(),
    onSelect: fn(),
    selected: null
  },
  component: FolderBrowser
});

export const Repositories = meta.story({});

Repositories.test("Picks a repository and enters a plain folder", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^blog/ }));
  await expect(args.onSelect).toHaveBeenCalledWith(expect.objectContaining({ label: "~/Projects/blog" }));

  await userEvent.click(canvas.getByRole("button", { name: "notes" }));
  await expect(args.onOpen).toHaveBeenCalledWith("/home/jan/Projects/notes");
});

Repositories.test("Does not offer a project that is added", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: /^craft-flow/ })).toBeDisabled();
  await expect(canvas.getByText("Already added")).toBeVisible();
});

Repositories.test("Goes up through the path", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "~" }));
  await expect(args.onOpen).toHaveBeenCalledWith("/home/jan");
});

export const Own = meta.story({
  args: { ownPath: "/home/jan/Projects/craft-flow", selected: "/home/jan/Projects/craft-flow" }
});

Own.test("Lets the project's own folder be chosen", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: /^craft-flow/ })).toBeEnabled();
  await expect(canvas.getByRole("button", { name: /^craft-flow/ })).toHaveAttribute("aria-pressed", "true");
});

export const Folder = meta.story({ args: { mode: "folder" } });

Folder.test("Enters repositories too and counts them", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("2 repositories in this folder")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: /^blog/ }));
  await expect(args.onOpen).toHaveBeenCalledWith("/home/jan/Projects/blog");
});

export const Home = meta.story({ args: { listing: HOME_LISTING, mode: "folder" } });

export const Empty = meta.story({ args: { listing: { ...PROJECTS_LISTING, folders: [] } } });

export const Loading = meta.story({ args: { listing: undefined } });

export const Failed = meta.story({ args: { error: "This folder cannot be read", listing: undefined } });

Failed.test("Offers the home folder", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Go to the home folder" }));
  await expect(args.onOpen).toHaveBeenCalledWith("~");
});
