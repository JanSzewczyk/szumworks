import type { Autonomy } from "@szumworks/shared/schemas/autonomy";
import type { ProjectDiscovery } from "@szumworks/shared/schemas/improvement";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { AutonomyCardView } from "./autonomy-card";

function autonomy(isAllowed: boolean, isEnabled: boolean): Autonomy {
  return { isAllowed, merges: [], projects: [{ isEnabled, projectId: "store" }] } as unknown as Autonomy;
}

const DISCOVERY = [{ notesFolder: "~/notes/store", projectId: "store" }] as Array<ProjectDiscovery>;

const meta = preview.meta({
  args: {
    autonomy: { data: autonomy(true, true), error: null },
    discovery: { data: DISCOVERY, error: null },
    projectId: "store"
  },
  component: AutonomyCardView,
  decorators: [withRouter]
});

export const On = meta.story({});

On.test("Shows both settings and leads to where they are changed", async ({ canvas }) => {
  await expect(canvas.getByText("On")).toBeVisible();
  await expect(canvas.getByText("~/notes/store")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/settings?group=autonomy");
});

export const HeldForAll = meta.story({ args: { autonomy: { data: autonomy(false, true), error: null } } });

HeldForAll.test("Says the switch over all projects stops it", async ({ canvas }) => {
  await expect(canvas.getByText("Held for all projects")).toBeVisible();
});

export const Nothing = meta.story({
  args: { autonomy: { data: autonomy(true, false), error: null }, discovery: { data: [], error: null } }
});

Nothing.test("Says both are not set", async ({ canvas }) => {
  await expect(canvas.getByText("Off")).toBeVisible();
  await expect(canvas.getByText("None")).toBeVisible();
});

export const Loading = meta.story({
  args: { autonomy: { data: undefined, error: null }, discovery: { data: DISCOVERY, error: null } }
});

export const Failed = meta.story({
  args: { autonomy: { data: undefined, error: new Error("GitHub did not answer") } }
});

Failed.test("Keeps what could be read", async ({ canvas }) => {
  await expect(canvas.getByText("Could not be read: GitHub did not answer")).toBeVisible();
  await expect(canvas.getByText("~/notes/store")).toBeVisible();
});
