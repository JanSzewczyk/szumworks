import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { ResultTab } from "./result-tab";
import { runDetails } from "./story-data";

const meta = preview.meta({
  args: {
    details: runDetails()
  },
  component: ResultTab
});

export const CriteriaMet = meta.story({});

CriteriaMet.test("Gives the evidence for each criterion", async ({ canvas }) => {
  await expect(canvas.getByText("Met")).toBeVisible();
  await expect(canvas.getByText("total.test.js multiplies two prices and passes.")).toBeVisible();
});

export const WithNotesAndDecisions = meta.story({
  args: {
    details: runDetails({
      decisions: [
        {
          at: "2026-03-02T11:00:00.000Z",
          kind: "send-back",
          reason: "Cover a missing quantity.",
          reviewMs: 60_000,
          waitingMs: 120_000
        }
      ],
      notes: [
        {
          file: "src/cart/total.js",
          id: 1,
          line: 2,
          role: "reviewer",
          round: 0,
          severity: "blocking",
          stepId: "review-0-1",
          text: "An item without a quantity gives NaN."
        }
      ]
    })
  }
});

WithNotesAndDecisions.test("Lists the note with its place and what the user said", async ({ canvas }) => {
  await expect(canvas.getByText("Blocking")).toBeVisible();
  await expect(canvas.getByText(/src\/cart\/total\.js:2/)).toBeVisible();
  await expect(canvas.getByText("Cover a missing quantity.")).toBeVisible();
});

export const NotJudged = meta.story({
  args: {
    details: runDetails({ steps: [] })
  }
});

NotJudged.test("Does not call an unjudged criterion met", async ({ canvas }) => {
  await expect(canvas.getByText("Not judged")).toBeVisible();
});
