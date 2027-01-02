import { FLOWS } from "@szumworks/shared/constants/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import * as React from "react";
import { expect, fn } from "storybook/test";
import preview from "#.storybook/preview";

import { FlowGraph } from "./flow-graph";
import { StepDetails } from "./step-details";

const { QA, REVIEW, VERIFY } = RunStepKind;

const meta = preview.meta({
  args: { flow: RunFlow.TASK, onSelect: fn(), selected: undefined, steps: FLOWS.task },
  component: FlowGraph,
  parameters: { layout: "padded" },
  render: function Render(args) {
    const [selected, setSelected] = React.useState(args.selected);
    const step = args.steps.find(({ kind }) => kind === selected);

    function select(kind: RunStepKind | undefined): void {
      args.onSelect(kind);
      setSelected(kind);
    }

    return (
      <div className="flex items-start gap-6">
        <div className="min-w-0 flex-1">
          <FlowGraph {...args} onSelect={select} selected={selected} />
        </div>
        {step ? (
          <div className="w-75 shrink-0">
            <StepDetails flow={args.flow} onClose={() => select(undefined)} step={step} />
          </div>
        ) : null}
      </div>
    );
  }
});

export const Task = meta.story({});

Task.test("Selects a step with a click", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^Gate Engine/ }));
  await expect(args.onSelect).toHaveBeenLastCalledWith("gate");
  await expect(canvas.getByRole("heading", { name: "Gate" })).toBeVisible();
});

Task.test("Keeps its lines when the selection changes", async ({ canvas, userEvent }) => {
  await expect(await canvas.findAllByText("does not pass")).toHaveLength(2);
  await userEvent.click(canvas.getByRole("button", { name: /^Build/ }));
  await expect(canvas.getAllByText("does not pass")).toHaveLength(2);
  await expect(canvas.getByText("sent back")).toBeVisible();
});

Task.test("Goes through the steps in their order with the keyboard", async ({ args, canvas, userEvent }) => {
  const names = ["Preparation", "Gate before the change", "Build", "Tests", "Gate", "Fixes", "Review"];
  for (const name of names) {
    await userEvent.tab();
    await expect(
      canvas.getByRole("button", { name: new RegExp(`^${name} (Engine|Developer|Tester|Reviewer)`) })
    ).toHaveFocus();
  }
  await userEvent.keyboard("{Enter}");
  await expect(args.onSelect).toHaveBeenLastCalledWith("review");
  await expect(canvas.getByRole("button", { name: /^Review/ })).toHaveAttribute("aria-pressed", "true");
});

Task.test("Says where each step sends the run back", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: /^Gate before/ })).toHaveAccessibleName(/The run stops$/);
  await expect(canvas.getByRole("button", { name: /^Review/ })).toHaveAccessibleName(/Back to: Fixes$/);
});

export const TaskWithSelectedStep = meta.story({ args: { selected: REVIEW } });

TaskWithSelectedStep.test("Does not move a step with the arrow keys", async ({ args, canvas, userEvent }) => {
  const step = canvas.getByRole("button", { name: /^Review/ });
  const before = step.getBoundingClientRect();
  step.focus();
  await userEvent.keyboard("{ArrowDown}{ArrowRight}");
  await expect(step.getBoundingClientRect()).toEqual(before);
  /** The library announces a move even when the new place is not accepted. */
  await expect(canvas.queryByText(/^Moved selected node/)).not.toBeInTheDocument();
  await expect(args.onSelect).not.toHaveBeenCalled();
});

TaskWithSelectedStep.test("Clears the selection with the close button", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Close" }));
  await expect(args.onSelect).toHaveBeenLastCalledWith(undefined);
  await expect(canvas.queryByRole("heading", { name: "Review" })).not.toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: /^Review/ })).toHaveAttribute("aria-pressed", "false");
});

TaskWithSelectedStep.test("Clears the selection with Escape", async ({ args, canvas, userEvent }) => {
  canvas.getByRole("button", { name: /^Review/ }).focus();
  await userEvent.keyboard("{Escape}");
  await expect(args.onSelect).toHaveBeenLastCalledWith(undefined);
});

TaskWithSelectedStep.test("Clears the selection with Escape on another step", async ({ args, canvas, userEvent }) => {
  const other = canvas.getByRole("button", { name: /^Your decision/ });
  other.focus();
  await userEvent.keyboard("{Escape}");
  await expect(args.onSelect).toHaveBeenCalledExactlyOnceWith(undefined);
  await expect(other).toHaveFocus();
});

TaskWithSelectedStep.test("Goes straight from one step to another", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^Build/ }));
  await expect(args.onSelect).toHaveBeenCalledExactlyOnceWith("build");
});

export const ChangeAcrossModules = meta.story({ args: { flow: RunFlow.MODULES, steps: FLOWS.modules } });

/** The ways back run on the right. */
export const PreparingFeature = meta.story({ args: { flow: RunFlow.FEATURE, steps: FLOWS.feature } });

export const OneStep = meta.story({ args: { flow: RunFlow.TRIAGE, steps: FLOWS.triage } });

export const EndsUnchanged = meta.story({ args: { flow: RunFlow.DEPENDENCIES, steps: FLOWS.dependencies } });

EndsUnchanged.test("Says which step can end the run early", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: /^Build/ })).toHaveAccessibleName(/No changes: the end$/);
});

/** No built-in flow has such a group yet. */
export const StepsAtTheSameTime = meta.story({
  args: { atOnce: [[VERIFY, REVIEW, QA]], flow: RunFlow.MODULES, steps: FLOWS.modules }
});
