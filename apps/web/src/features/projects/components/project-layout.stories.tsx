import { expect, fn, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { withRouter } from "#.storybook/with-router";

import { loadedProject } from "../test/loaded-project";
import { project } from "../test/story-data";
import { ProjectLayout } from "./project-layout";

const meta = preview.meta({
  args: { children: "The page of the tab", onTabChange: fn(), projectId: "store", tab: "gate" },
  beforeEach: () => loadedProject(),
  component: ProjectLayout,
  decorators: [withRouter, withQuery]
});

export const Gate = meta.story({});

Gate.test("Shows the page under the header, in the tab of the address", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 1, name: "store" })).toBeVisible();
  await expect(canvas.getByRole("tab", { name: "Gate" })).toHaveAttribute("aria-selected", "true");
  await expect(canvas.getByRole("tabpanel", { name: "Gate" })).toHaveTextContent("The page of the tab");
});

Gate.test("Opens another page only when it is chosen", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: "Gate" }));
  await userEvent.keyboard("{ArrowRight}");
  await expect(canvas.getByRole("tab", { name: "Schedule" })).toHaveFocus();
  await expect(args.onTabChange).not.toHaveBeenCalled();

  await userEvent.keyboard("{Enter}");
  await expect(args.onTabChange).toHaveBeenCalledExactlyOnceWith("schedule");
});

Gate.test("Scans again from the menu and gives the focus back to it", async ({ canvas, userEvent }) => {
  const menu = canvas.getByRole("button", { name: "More actions" });
  await userEvent.click(menu);
  await userEvent.click(await screen.findByRole("menuitem", { name: "Scan again" }));

  await expect(await screen.findByText("The repository cannot be read")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(menu).toHaveFocus());
});

export const MissingFolder = meta.story({
  beforeEach: () => loadedProject({ project: project({ folderState: "missing" }) })
});

MissingFolder.test("Asks for the folder above every page", async ({ canvas }) => {
  await expect(canvas.getByRole("alert")).toHaveTextContent("There is no repository in ~/projects/store");
  await expect(canvas.getByRole("button", { name: "Point to folder" })).toBeVisible();
});

export const MissingFolderOverview = MissingFolder.extend({ args: { tab: "overview" } });

MissingFolderOverview.test("Leaves it to the list of the overview", async ({ canvas }) => {
  await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
});
