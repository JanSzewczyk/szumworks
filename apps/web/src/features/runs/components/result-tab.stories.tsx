import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { proof, runDetails, runStep } from "../test/story-data";
import { ResultTab } from "./result-tab";

const meta = preview.meta({
  args: {
    details: runDetails()
  },
  component: ResultTab
});

export const CriteriaMet = meta.story({});

CriteriaMet.test("Gives the evidence for each criterion", async ({ canvas }) => {
  await expect(canvas.getByText("Met")).toBeVisible();
  await expect(canvas.getByText("src/cart/total.test.js")).toBeVisible();
  await expect(canvas.getByText("total.test.js multiplies two prices and passes.")).toBeVisible();
});

export const WithNotesAndDecisions = meta.story({
  args: {
    details: runDetails({
      decisions: [
        {
          at: "2026-03-02T11:00:00.000Z",
          isAutomatic: false,
          kind: "send-back",
          reason: "Cover a missing quantity.",
          reviewMs: 60_000,
          stepId: null,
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
    details: runDetails({ evidence: [], steps: [] })
  }
});

NotJudged.test("Does not call an unjudged criterion met", async ({ canvas }) => {
  await expect(canvas.getByText("Unproven")).toBeVisible();
});

export const OnlyAClaim = meta.story({
  args: {
    details: runDetails({ evidence: [] })
  }
});

OnlyAClaim.test("Does not take a member's word for a proof", async ({ canvas }) => {
  await expect(canvas.getByText("Unproven")).toBeVisible();
  await expect(canvas.queryByText("Met")).not.toBeInTheDocument();
});

export const OutdatedProof = meta.story({
  args: {
    details: runDetails({
      evidence: [
        proof({ isValid: false, kind: "command", name: "Prints the total", ref: "node total.mjs", text: "42\n" })
      ]
    })
  }
});

OutdatedProof.test("Keeps an old proof but does not count it", async ({ canvas }) => {
  await expect(canvas.getByText("Unproven")).toBeVisible();
  await expect(canvas.getByText("Does not prove the change as it is now")).toBeVisible();
});

export const AcrossModules = meta.story({
  args: {
    details: runDetails({
      steps: ["apps/api", "apps/web"].map((modulePath) =>
        runStep({ memberId: modulePath, memberName: "Developer", modulePath, role: "developer" })
      )
    })
  }
});

AcrossModules.test("Names the module of each piece of work", async ({ canvas }) => {
  await expect(canvas.getByText("apps/api")).toBeVisible();
  await expect(canvas.getByText("apps/web")).toBeVisible();
});
