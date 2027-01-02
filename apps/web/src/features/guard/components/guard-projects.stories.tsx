import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { check, project } from "../test/story-data";
import { GuardProjects } from "./guard-projects";

const SHOP = project("shop");

const meta = preview.meta({
  args: {
    checks: [
      ...CHECK_KINDS.map((kind) => check(kind)),
      ...CHECK_KINDS.map((kind) => check(kind, { enabled: kind === "gate" || kind === "names", projectId: "blog" })),
      ...CHECK_KINDS.map((kind) => check(kind, { enabled: false, projectId: "shop" }))
    ],
    onSwitch: fn(),
    projects: [project("store"), project("blog"), SHOP],
    switchingId: null
  },
  component: GuardProjects,
  decorators: [withRouter]
});

export const ThreeProjects = meta.story({});

ThreeProjects.test("Shows how much is checked and how often", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /store/ })).toHaveTextContent("5 of 5Every hour");
  await expect(canvas.getByRole("row", { name: /blog/ })).toHaveTextContent("2 of 5Daily");
  await expect(canvas.getByRole("row", { name: /shop/ })).toHaveTextContent("None–");
});

ThreeProjects.test("Is on where any check is", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Guard in blog" })).toBeChecked();
  await expect(canvas.getByRole("switch", { name: "Guard in shop" })).not.toBeChecked();
});

ThreeProjects.test("Switches a project at once", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Guard in shop" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(SHOP, true);
});

ThreeProjects.test("Leads to the dialog of a project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Change: shop" })).toHaveAttribute(
    "href",
    "/team/guard?project=shop&tab=config"
  );
});
