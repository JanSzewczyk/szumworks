import { expect } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";
import { runStep } from "../test/story-data";
import { ReportSection } from "./report-section";

const meta = preview.meta({
  args: {
    details: {
      cards: [
        { exists: true, taskId: "1", title: "Test the rounding of discounts" },
        { exists: false, taskId: "2", title: "Test the empty cart" }
      ],
      steps: [
        runStep({
          kind: "report",
          result: {
            changedFiles: [],
            criteria: [],
            findings: [
              { file: null, line: null, severity: "minor", text: "Branches stay after a merge." },
              { file: "src/cart/discount.js", line: null, severity: "blocking", text: "No test covers a discount." }
            ],
            notes: "Two files with money in them have no tests.",
            question: null,
            status: "done"
          }
        })
      ]
    }
  },
  component: ReportSection,
  decorators: [withRouter]
});

export const WithProposals = meta.story({});

WithProposals.test("Puts what matters first and links the proposals that still exist", async ({ canvas }) => {
  const [first] = canvas.getAllByRole("listitem");
  await expect(first).toHaveTextContent("Important");
  await expect(canvas.getByRole("link", { name: "Test the rounding of discounts" })).toBeVisible();
  await expect(canvas.getByText("Test the empty cart (removed)")).toBeVisible();
});

export const NotReady = meta.story({ args: { details: { cards: [], steps: [] } } });

NotReady.test("Says that there is no report yet", async ({ canvas }) => {
  await expect(canvas.getByText("There is no report yet.")).toBeVisible();
});
