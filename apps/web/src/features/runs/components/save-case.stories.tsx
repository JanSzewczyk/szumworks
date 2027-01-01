import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { CaseForm } from "./save-case";

const meta = preview.meta({
  args: {
    draft: {
      caseId: null,
      description: "Add tax to the total.",
      isSolved: true,
      refusal: null,
      tests: ["src/cart.test.ts", "src/tax.test.ts"]
    },
    onSave: fn(),
    pending: false,
    runId: "run"
  },
  component: CaseForm
});

export const Solved = meta.story({});

Solved.test("Saves a success to the regression set with the chosen tests", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("checkbox", { name: "src/tax.test.ts" }));
  await userEvent.click(canvas.getByRole("button", { name: "Save case" }));
  await expect(args.onSave).toHaveBeenCalledWith({
    description: "Add tax to the total.",
    runId: "run",
    set: "regression",
    tests: ["src/cart.test.ts"]
  });
});

export const Failure = meta.story({
  args: {
    draft: { caseId: null, description: "Add tax.", isSolved: false, refusal: null, tests: [] }
  }
});

Failure.test("Warns that there is no known good answer", async ({ canvas }) => {
  await expect(canvas.getByText(/no known good answer/)).toBeVisible();
});
