import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { expect, fn, mocked, screen, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import type { GuardSave } from "../schemas/guard-project-values";
import { check, project } from "../test/story-data";
import { GuardProjectDialog } from "./guard-project-dialog";

const meta = preview.meta({
  args: {
    checks: CHECK_KINDS.map((kind) => check(kind, { enabled: kind !== "gate" })),
    onClose: fn(),
    onSave: fn(async (saves: Array<GuardSave>) => saves.map((save) => ({ error: null, save }))),
    project: project("store")
  },
  component: GuardProjectDialog,
  decorators: [withRouter]
});

export const Open = meta.story({
  play: async () => {
    /** It fades in. */
    await waitFor(() => expect(screen.getByRole("dialog", { name: "store" })).toBeVisible());
  }
});

Open.test("Keeps the frequency of what is off closed", async () => {
  const gate = screen.getByRole("combobox", { name: "Frequency: Gate on a fresh main branch" });
  await expect(gate).toBeDisabled();
  await expect(gate).toHaveTextContent("Weekly");
  await expect(screen.getByRole("combobox", { name: "Frequency: Security alerts" })).toBeEnabled();
});

Open.test("Sends only what changed, then closes", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Gate on a fresh main branch" }));
  await userEvent.click(screen.getByRole("combobox", { name: "Frequency: Security alerts" }));
  await userEvent.click(await screen.findByRole("option", { name: "Every hour" }));
  /** The page is hidden from assistive technology until the list has closed. */
  await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  await expect(args.onSave).toHaveBeenCalledExactlyOnceWith([
    { key: "security", settings: { enabled: true, intervalMinutes: 60 } },
    { key: "gate", settings: { enabled: true, intervalMinutes: 10_080 } }
  ]);
});

Open.test("Sends nothing when nothing changed", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  await expect(args.onSave).not.toHaveBeenCalled();
});

export const PartlyRefused = meta.story({
  args: {
    onSave: fn(async (saves: Array<GuardSave>) =>
      saves.map((save) => ({ error: save.key === "ci" ? "The database is locked" : null, save }))
    )
  }
});

PartlyRefused.test("Stays open and sends only the refused check again", async ({ args, userEvent }) => {
  await userEvent.click(screen.getByRole("switch", { name: "Red CI on the main branch" }));
  await userEvent.click(screen.getByRole("switch", { name: "Gate on a fresh main branch" }));
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await expect(await screen.findByRole("alert")).toHaveTextContent("The database is locked");
  const refused = screen.getByRole("switch", { name: "Red CI on the main branch" });
  await expect(refused).toHaveAccessibleDescription("The database is locked");
  await waitFor(() => expect(refused).toHaveFocus());
  await expect(args.onClose).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(args.onSave).toHaveBeenCalledTimes(2));
  await expect(mocked(args.onSave).mock.lastCall?.[0].map(({ key }) => key)).toEqual(["ci"]);
});
