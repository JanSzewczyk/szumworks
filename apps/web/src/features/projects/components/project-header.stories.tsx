import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { project } from "../test/story-data";
import { ProjectHeader } from "./project-header";

const meta = preview.meta({
  args: {
    checking: false,
    onRemove: fn(),
    onRescan: fn(),
    onSwitch: fn(),
    project: project(),
    switching: false
  },
  component: ProjectHeader,
  decorators: [withRouter]
});

export const Ready = meta.story({});

Ready.test("Names the project, its state and where it lives", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { level: 1, name: "store" })).toBeVisible();
  await expect(canvas.getByText("Ready")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "acme/store" })).toHaveAttribute(
    "href",
    "https://github.com/acme/store"
  );
  await expect(canvas.getByText("~/projects/store")).toBeVisible();
});

Ready.test("Offers to scan again, switch off and remove", async ({ args, canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Switch project off" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);

  await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Remove project" }));
  await expect(args.onRemove).toHaveBeenCalledOnce();

  await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Scan again" }));
  await expect(args.onRescan).toHaveBeenCalledOnce();
});

Ready.test("Leads to a new task of this project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Add task" })).toHaveAttribute(
    "href",
    "/tasks?projectId=store&task=new"
  );
});

Ready.test("Leads to the team of this project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Team" })).toHaveAttribute("href", "/projects/store/team");
});

export const SwitchedOff = meta.story({ args: { project: project({ enabled: false, status: "needs-fix" }) } });

SwitchedOff.test("Offers to switch the project on", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("Off")).toBeVisible();
  await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Switch project on" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(true);
});

export const Checking = meta.story({ args: { checking: true } });

Checking.test("Says the gate runs instead of the last verdict", async ({ canvas }) => {
  await expect(canvas.getByText("Checking")).toBeVisible();
  await expect(canvas.queryByText("Ready")).not.toBeInTheDocument();
});

export const NoFolder = meta.story({ args: { project: project({ folderState: "missing", remoteUrl: null }) } });

NoFolder.test("Cannot scan a folder that is not there", async ({ canvas, userEvent }) => {
  await expect(canvas.getByText("Folder missing")).toBeVisible();
  await userEvent.click(await canvas.findByRole("button", { name: "More actions" }));
  await expect(await screen.findByRole("menuitem", { name: "Scan again" })).toHaveAttribute("aria-disabled", "true");
});
