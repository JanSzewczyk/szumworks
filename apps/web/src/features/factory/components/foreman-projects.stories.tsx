import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { project, routine } from "../test/story-data";
import { ForemanProjects } from "./foreman-projects";

const SHOP = project({
  enabled: false,
  id: "shop",
  lines: { ...DEFAULT_LINES, features: { enabled: true, level: 1 }, maintenance: { enabled: true, level: 1 } },
  name: "shop"
});
const STORE = project({
  lines: {
    discovery: { enabled: false, level: 0 },
    features: { enabled: false, level: 1 },
    maintenance: { enabled: false, level: 1 }
  }
});

const meta = preview.meta({
  args: {
    onSwitch: fn(),
    projects: [STORE, SHOP],
    routines: [
      ...ROUTINE_KINDS.map((kind) => routine({ enabled: false, kind })),
      ...ROUTINE_KINDS.map((kind, index) => routine({ enabled: index < 3, kind, projectId: "shop" }))
    ],
    switchingId: null
  },
  component: ForemanProjects,
  decorators: [withRouter]
});

export const TwoProjects = meta.story({});

TwoProjects.test("Shows what the foreman does in each project", async ({ canvas }) => {
  await expect(canvas.getByRole("row", { name: /shop/ })).toHaveTextContent("Maintenance, New features3 of 7");
  await expect(canvas.getByRole("row", { name: /store/ })).toHaveTextContent("NoneNone");
});

TwoProjects.test("Switches a project at once", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("switch", { name: "Foreman in shop" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(SHOP, true);
});

TwoProjects.test("Leads to the dialog of a project", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Change: shop" })).toHaveAttribute(
    "href",
    "/team/foreman?project=shop&tab=config"
  );
});

export const Switching = meta.story({ args: { switchingId: "shop" } });

Switching.test("Waits for the answer", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Foreman in shop" })).toBeDisabled();
  await expect(canvas.getByRole("switch", { name: "Foreman in store" })).toBeEnabled();
});

export const NoProjects = meta.story({ args: { projects: [], routines: [] } });

NoProjects.test("Says so", async ({ canvas }) => {
  await expect(canvas.getByText("No projects")).toBeVisible();
});
