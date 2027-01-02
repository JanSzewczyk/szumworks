import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { EVENTS, NOW } from "../test/story-data";
import { RecentEvents } from "./recent-events";

const meta = preview.meta({
  args: { events: EVENTS, now: NOW },
  component: RecentEvents
});

export const Mixed = meta.story({});

Mixed.test("Says what happened and when", async ({ canvas }) => {
  const rows = canvas.getAllByRole("listitem");
  await expect(rows[0]).toHaveTextContent("Gate failed npm run test11:22");
  await expect(rows[1]).toHaveTextContent("41f78d7 drop the plugin09:38");
  await expect(rows[2]).toHaveTextContent("Outdated agent names 1 problemyesterday");
  await expect(rows[3]).toHaveTextContent("New task Security alerts: 3226 Dec 2026");
  await expect(canvas.getByRole("img", { name: "Commit" })).toBeVisible();
});

export const Outcomes = meta.story({
  args: {
    events: [
      { at: NOW.toISOString(), failedCommand: null, kind: "gate", status: "passed" },
      { at: new Date(2027, 0, 2, 11).toISOString(), failedCommand: null, kind: "gate", status: "interrupted" },
      {
        at: new Date(2027, 0, 2, 10).toISOString(),
        checkKind: "security",
        kind: "check",
        message: "",
        outcome: "unknown"
      }
    ]
  }
});

Outcomes.test("Tells a pass, an interruption and a check that could not run apart", async ({ canvas }) => {
  await expect(canvas.getByText("Gate passed")).toBeVisible();
  await expect(canvas.getByText("Gate interrupted")).toBeVisible();
  await expect(canvas.getByText("could not run")).toBeVisible();
});
