import { type FlowStep, RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { flowStep } from "@szumworks/shared/utils/flow";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { StepDetails } from "./step-details";

function stepOf(flow: RunFlow, kind: RunStepKind): FlowStep {
  const step = flowStep({ flow }, kind);
  if (!step) throw new Error(`No step ${kind} in ${flow}`);
  return step;
}

const verdict = stepOf(RunFlow.TASK, RunStepKind.REVIEW);

const meta = preview.meta({
  args: { flow: RunFlow.TASK, onClose: fn(), step: verdict },
  component: StepDetails,
  decorators: [
    (Story) => (
      <div className="w-75">
        <Story />
      </div>
    )
  ]
});

export const Verdict = meta.story({});

Verdict.test("Says who, when, what the gate is and where the run goes back", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "Review" })).toBeVisible();
  const values = canvas.getAllByRole("definition").map(({ textContent }) => textContent);
  await expect(values).toEqual(["Reviewer", "In every round", "A team member's verdict", "Back to: Fixes"]);
});

Verdict.test("Closes", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Close" }));
  await expect(args.onClose).toHaveBeenCalledOnce();
});

/** The user has taken away its right to send the change back. */
export const Advice = meta.story({ args: { step: { ...verdict, gate: null, returnsTo: null } } });

Advice.test("Does not say where the run goes back", async ({ canvas }) => {
  await expect(canvas.getByText("Advice for you")).toBeVisible();
  await expect(canvas.queryByText("When it does not pass")).not.toBeInTheDocument();
});

/** It has no gate, so there is less to say. */
export const Repair = meta.story({
  args: { flow: RunFlow.MODULES, step: stepOf(RunFlow.MODULES, RunStepKind.FIXES) }
});

export const ReturnsToItself = meta.story({
  args: { flow: RunFlow.FEATURE, step: stepOf(RunFlow.FEATURE, RunStepKind.PLAN) }
});

ReturnsToItself.test("Says that the step is repeated", async ({ canvas }) => {
  await expect(canvas.getByText("Repeats this step")).toBeVisible();
});
