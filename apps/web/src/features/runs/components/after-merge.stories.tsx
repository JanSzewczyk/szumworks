import { EMPTY_OUTCOME } from "@szumworks/shared/constants/run";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { AfterMergeForm } from "./after-merge";

const meta = preview.meta({
  args: { onSave: fn(), outcome: { ...EMPTY_OUTCOME, ci: "passed" }, pending: false },
  component: AfterMergeForm
});

export const Merged = meta.story({});

Merged.test("Marks a bug with what is wrong", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("checkbox", { name: "A bug was found in this change" }));
  await userEvent.type(canvas.getByRole("textbox", { name: "What is wrong" }), "Rounds down");
  await userEvent.click(canvas.getByRole("button", { name: "Save" }));
  await expect(args.onSave).toHaveBeenCalledWith({ bugNote: "Rounds down", hasBug: true, isReverted: false });
});

export const Reverted = meta.story({
  args: {
    outcome: { ...EMPTY_OUTCOME, ci: "failed", revertCommit: "0123456789", revertedAt: "2026-03-03T10:00:00.000Z" }
  }
});
