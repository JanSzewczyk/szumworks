import { expect, fn, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { trial } from "../test/story-data";
import { TrialsTable } from "./trials-table";

const meta = preview.meta({
  args: {
    onVerdict: fn(),
    trials: [
      trial(),
      trial({
        gate: false,
        id: "failed",
        judgement: null,
        outcome: "failed",
        reason: { code: "turn-limit", detail: "" },
        tests: null,
        variant: 1
      }),
      trial({ gate: null, id: "waiting", judgement: null, outcome: null, runId: null, tests: null, variant: 1 })
    ]
  },
  component: TrialsTable,
  decorators: [withRouter]
});

export const Trials = meta.story({});

Trials.test("Takes the user's verdict", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getAllByRole("radio", { name: "No" })[0] as HTMLElement);
  await expect(args.onVerdict).toHaveBeenCalledWith("trial", false);
});

Trials.test("Leads from the judge's score to the transcript", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "1 of 1 criteria" }));
  await expect(await screen.findByRole("link", { name: "Judge's transcript" })).toHaveAttribute(
    "href",
    "/api/evaluations/runs/run/transcripts/judge.jsonl"
  );
});
