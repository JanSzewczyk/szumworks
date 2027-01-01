import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";

import { VersionsTable } from "./member-history";

const meta = preview.meta({
  args: {
    onRestore: fn(),
    statistics: {
      recent: [],
      runs: {},
      versions: [
        {
          approved: { hits: ["a"], runs: ["a", "b"] },
          costUsd: { runs: ["a"], value: 0.8 },
          notes: [{ runs: ["a", "b"], text: "Missing test for the empty cart" }],
          rounds: { runs: ["a", "b"], value: 1.5 },
          runs: ["a", "b"],
          version: 1,
          withoutFixes: { hits: [], runs: ["a"] }
        }
      ]
    },
    versions: [
      { createdAt: "2026-03-05T10:00:00.000Z", version: 2 },
      { createdAt: "2026-03-01T10:00:00.000Z", version: 1 }
    ]
  },
  component: VersionsTable
});

export const Versions = meta.story({});

Versions.test("Restores an earlier version after a confirmation", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText("50% (1/2)")).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Restore" }));
  await userEvent.click((await screen.findAllByRole("button", { name: "Restore" })).at(-1) as HTMLElement);
  await expect(args.onRestore).toHaveBeenCalledWith(1);
});
