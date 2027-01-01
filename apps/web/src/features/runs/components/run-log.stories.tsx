import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { runEvent } from "../test/story-data";
import { RunLog } from "./run-log";

const meta = preview.meta({
  args: {
    events: [
      runEvent({ id: 1, text: "Reading the cart module." }),
      runEvent({ command: "npm test", durationMs: 900, exitCode: 1, id: 2, kind: "command", text: "1 test failed" }),
      runEvent({ id: 3, kind: "refused", text: "Agents do not push.", tool: "Bash" })
    ],
    running: false
  },
  component: RunLog
});

export const Finished = meta.story({});

Finished.test("Marks a failed command and a refusal", async ({ canvas }) => {
  await expect(canvas.getByText(/code 1/)).toBeVisible();
  await expect(canvas.getByText("Refused: Bash")).toBeVisible();
});

export const Waiting = meta.story({ args: { events: [], running: true } });

Waiting.test("Says that no line has come yet", async ({ canvas }) => {
  await expect(canvas.getByText("Waiting for the first line.")).toBeVisible();
});

export const Long = meta.story({
  args: {
    events: Array.from({ length: 250 }, (_, index) => runEvent({ id: index + 1, text: `Line ${index + 1}` }))
  }
});

Long.test("Draws the newest hundred lines and pages back", async ({ canvas, userEvent }) => {
  await expect(canvas.getByText("Line 250")).toBeVisible();
  await expect(canvas.queryByText("Line 150")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Earlier lines" }));
  await expect(canvas.getByText("Line 150")).toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Later lines" })).toBeVisible();
});
