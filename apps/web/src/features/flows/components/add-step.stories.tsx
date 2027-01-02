import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { AddStep } from "./add-step";

const { DECISION, GATE, QA, REVIEW, VERIFY } = RunStepKind;

const content = builtInContent(RunFlow.MODULES);

const meta = preview.meta({
  args: {
    flow: RunFlow.MODULES,
    onAdd: fn(),
    onClose: fn(),
    place: { after: GATE, before: DECISION, options: [VERIFY, REVIEW, QA].map((kind) => ({ content, kind })) }
  },
  component: AddStep,
  decorators: [
    (Story) => (
      <div className="w-75">
        <Story />
      </div>
    )
  ]
});

export const SeveralSteps = meta.story({});

SeveralSteps.test("Takes the focus and adds the chosen step", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByRole("list", { name: "Add a step after: Gate" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: /^Check against the criteria/ })).toHaveFocus();
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  await expect(args.onAdd).toHaveBeenCalledExactlyOnceWith({ content, kind: REVIEW });
});
