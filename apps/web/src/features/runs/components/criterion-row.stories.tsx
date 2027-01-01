import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { proof, runStep } from "../test/story-data";
import { CriterionRow } from "./criterion-row";

const meta = preview.meta({
  args: {
    criterion: {
      judgements: [
        { met: true, role: "qa", step: runStep({ kind: "qa", memberName: "QA" }), text: "The total is 42." }
      ],
      proofs: [
        proof(),
        proof({ id: 2, kind: "command", name: "Prints the total", ref: "node total.mjs", text: "42" }),
        proof({ id: 3, kind: "screenshot", name: "The cart with two items", ref: "7-1" })
      ],
      state: "met",
      text: "The total multiplies every price by its quantity"
    },
    runId: "run"
  },
  component: CriterionRow
});

export const Proven = meta.story({});

Proven.test("Shows each proof with where it comes from", async ({ canvas, userEvent }) => {
  await expect(canvas.getByText("src/cart/total.test.js")).toBeVisible();
  await expect(canvas.getByRole("link", { name: "The cart with two items" })).toHaveAttribute(
    "href",
    "/api/runs/run/evidence/3"
  );
  await userEvent.click(canvas.getByText("Command output"));
  await expect(canvas.getByText("42")).toBeVisible();
});

export const NotMet = meta.story({
  args: {
    criterion: {
      judgements: [
        {
          met: false,
          role: "reviewer",
          step: runStep({ kind: "verify", memberName: "Verifier" }),
          text: "It adds them."
        }
      ],
      proofs: [],
      state: "notMet",
      text: "The total multiplies every price by its quantity"
    }
  }
});

NotMet.test("Says who found it not met", async ({ canvas }) => {
  await expect(canvas.getByText("Verifier (Not met)")).toBeVisible();
});
