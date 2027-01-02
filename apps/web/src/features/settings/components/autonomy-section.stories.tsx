import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { AutonomySettings } from "./autonomy-section";

const meta = preview.meta({
  args: { autonomy: { isAllowed: false, merges: [] }, onSwitch: fn(), pending: false },
  component: AutonomySettings,
  decorators: [withRouter]
});

export const Off = meta.story({});

Off.test("Says that nothing was merged yet", async ({ canvas }) => {
  await expect(canvas.getByRole("switch", { name: "Automatic merging is on" })).not.toBeChecked();
  await expect(canvas.getByText("Nothing has been merged automatically yet.")).toBeVisible();
});

export const On = meta.story({
  args: {
    autonomy: {
      isAllowed: true,
      merges: [
        {
          facts: {
            approvals: 21,
            baseCommit: "1111111",
            ci: "passed",
            commit: "2222222aaaa",
            files: ["package.json", "package-lock.json"],
            gateCommands: ["npm run lint", "npm test"],
            mainCi: "passed",
            packages: [{ from: "5.0.1", name: "vitest", to: "5.0.2" }],
            protection: "test",
            required: 20
          },
          mergedAt: "2026-03-02T10:00:00.000Z",
          projectId: "store",
          projectName: "store",
          runId: "run",
          title: "Tool patches"
        }
      ]
    }
  }
});

On.test("Stops every automatic merge with one switch", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByText(/vitest 5.0.1 → 5.0.2. CI green on 2222222,/)).toBeVisible();
  await userEvent.click(canvas.getByRole("switch", { name: "Automatic merging is on" }));
  await expect(args.onSwitch).toHaveBeenCalledWith(false);
});
