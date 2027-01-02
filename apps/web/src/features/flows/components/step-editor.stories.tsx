import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import * as React from "react";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { stepsOfContent } from "../utils/edited-flow";
import { StepEditor } from "./step-editor";

const DRAFT = builtInContent(RunFlow.MODULES);

const meta = preview.meta({
  args: {
    draft: DRAFT,
    flow: RunFlow.MODULES,
    kind: RunStepKind.REVIEW as RunStepKind,
    onChange: fn(),
    onClose: fn(),
    onRemoved: fn()
  },
  decorators: [
    (Story) => (
      <div className="w-75">
        <Story />
      </div>
    )
  ],
  render: function Render({
    kind,
    onChange,
    ...args
  }: Omit<React.ComponentProps<typeof StepEditor>, "step"> & { kind: RunStepKind }) {
    const [draft, setDraft] = React.useState(args.draft);
    const step = stepsOfContent(args.flow, draft).find((item) => item.kind === kind);
    return step ? (
      <StepEditor
        {...args}
        draft={draft}
        onChange={(next, said) => {
          onChange(next, said);
          setDraft(next);
        }}
        step={step}
      />
    ) : (
      <p>Removed</p>
    );
  }
});

/** It can go both ways. */
export const Verdict = meta.story({});

Verdict.test("Keeps the focus while the step can still be moved", async ({ canvas, userEvent }) => {
  const up = canvas.getByRole("button", { name: "Move up: Review" });
  await userEvent.click(up);
  await expect(up).toBeDisabled();
  const down = canvas.getByRole("button", { name: "Move down: Review" });
  await expect(down).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await expect(down).toBeEnabled();
  await expect(down).toHaveFocus();
});

Verdict.test("Tells when the step is gone", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Review" }));
  await expect(args.onRemoved).toHaveBeenCalledOnce();
  await expect(canvas.queryByRole("heading", { name: "Review" })).not.toBeInTheDocument();
});

/** Only one role can do it. */
export const OneRole = meta.story({ args: { kind: RunStepKind.QA } });

OneRole.test("Names the role instead of a choice", async ({ canvas }) => {
  await expect(canvas.queryByRole("combobox", { name: "Who: App check" })).not.toBeInTheDocument();
  await expect(canvas.getByRole("combobox", { name: "Gate: App check" })).toBeVisible();
});

export const FixedChecks = meta.story({ args: { kind: RunStepKind.GATE } });

export const FixedDecision = meta.story({ args: { kind: RunStepKind.DECISION } });

export const FixedWork = meta.story({ args: { kind: RunStepKind.BUILD } });

FixedWork.test("Says why it stays", async ({ canvas }) => {
  await expect(canvas.getByText("Cannot be removed or moved: the flow does not work without it.")).toBeVisible();
  await expect(canvas.getAllByRole("button")).toEqual([canvas.getByRole("button", { name: "Close" })]);
});
