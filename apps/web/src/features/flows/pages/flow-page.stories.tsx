import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import * as React from "react";
import { expect, fn, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { withRouter } from "#.storybook/with-router";

import { BUILT_IN, loadFlowGraph, loadFlows, SHORTER, withTask } from "../test/story-data";
import { FlowPage } from "./flow-page";

const meta = preview.meta({
  args: {
    fallback: "No such flow",
    flowId: RunFlow.TASK,
    onStepChange: fn(),
    onViewChange: fn(),
    step: undefined,
    view: undefined
  },
  async beforeEach() {
    loadFlows(BUILT_IN);
    await loadFlowGraph();
  },
  component: FlowPage,
  decorators: [
    (Story) => (
      <div className="flex flex-col gap-6">
        <Story />
      </div>
    ),
    withQuery,
    withRouter
  ],
  parameters: { layout: "padded" },
  /** Keeps what the address would. */
  render: function Render(args) {
    const [step, setStep] = React.useState(args.step);
    const [view, setView] = React.useState(args.view);
    return (
      <FlowPage
        {...args}
        onStepChange={(next) => {
          args.onStepChange(next);
          setStep(next);
        }}
        onViewChange={(next) => {
          args.onViewChange(next);
          setView(next);
        }}
        step={step}
        view={view}
      />
    );
  }
});

export const Graph = meta.story({});

Graph.test(
  "Shows the details of a step and gives the focus back when they close",
  async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole("tab", { name: "Graph" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(await canvas.findByRole("button", { name: /^Review/ }));
    await expect(args.onStepChange).toHaveBeenLastCalledWith("review");
    await expect(canvas.getByRole("heading", { name: "Review" })).toBeVisible();
    await expect(canvas.queryByText(/^Cannot be removed/)).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    await expect(args.onStepChange).toHaveBeenLastCalledWith(undefined);
    await expect(canvas.queryByRole("heading", { name: "Review" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: /^Review/ })).toHaveFocus();
  }
);

Graph.test("Changes to the list", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: "List" }));
  await expect(args.onViewChange).toHaveBeenCalledExactlyOnceWith("list");
  await expect(canvas.getByRole("row", { name: /^Review Reviewer/ })).toHaveTextContent("Back to: Fixes");
});

Graph.test("Leads to the editor", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/flows/task/edit");
});

export const WithSelectedStep = meta.story({ args: { step: RunStepKind.REVIEW } });

WithSelectedStep.test("Keeps the step while the list is shown", async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: "List" }));
  await userEvent.click(canvas.getByRole("tab", { name: "Graph" }));
  await expect(await canvas.findByRole("heading", { name: "Review" })).toBeVisible();
  await expect(args.onStepChange).not.toHaveBeenCalled();
});

/** Too little room next to the graph. */
export const DetailsBelow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-200">
        <Story />
      </div>
    )
  ]
});

DetailsBelow.test("Scrolls to the details of the selected step", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Preparation/ }));
  const details = canvas.getByRole("heading", { name: "Preparation" });
  const graph = canvas.getByRole("button", { name: /^Publishing/ });
  await expect(details.getBoundingClientRect().top).toBeGreaterThan(graph.getBoundingClientRect().bottom);
  await waitFor(() => expect(details.getBoundingClientRect().bottom).toBeLessThan(window.innerHeight));
});

export const List = meta.story({ args: { view: "list" } });

List.test("Opens the editor in the same view", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/flows/task/edit?view=list");
});

List.test("Shows the steps the engine executes, in its order", async ({ canvas }) => {
  const [, ...rows] = canvas.getAllByRole("row");
  await expect(rows).toHaveLength(9);
  await expect(rows[0]).toHaveTextContent("PreparationEngineOnce");
  await expect(rows.at(-1)).toHaveTextContent("Publishing");
});

export const Changed = meta.story({ args: { view: "list" }, beforeEach: () => loadFlows(withTask(SHORTER)) });

Changed.test("Shows the version in use", async ({ canvas }) => {
  await expect(canvas.getByText("Changed")).toBeVisible();
  await expect(canvas.getByText("Rounds of fixes: 2")).toBeVisible();
  await expect(canvas.queryByRole("row", { name: /^Tests/ })).not.toBeInTheDocument();
});

/** Nothing in it can be changed, and it has no review. */
export const FixedFlow = meta.story({ args: { flowId: RunFlow.TRIAGE, step: RunStepKind.REVIEW } });

FixedFlow.test("Has no way to the editor and ignores a step of another flow", async ({ canvas }) => {
  await expect(await canvas.findByRole("button", { name: /^Report/ })).toHaveAttribute("aria-pressed", "false");
  await expect(canvas.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
});

export const UnknownFlow = meta.story({ args: { flowId: "nope" } });

UnknownFlow.test("Shows the fallback", async ({ canvas }) => {
  await expect(canvas.getByText("No such flow")).toBeVisible();
  await expect(canvas.queryByRole("tab")).not.toBeInTheDocument();
});

export const Phone = meta.story({ globals: { viewport: { value: "mobile1" } } });

Phone.test("Opens the list, with the gate and the way back of each step", async ({ args, canvas }) => {
  await expect(canvas.getByRole("tab", { name: "List" })).toHaveAttribute("aria-selected", "true");
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
  const steps = canvas.getAllByRole("listitem");
  await expect(steps).toHaveLength(9);
  await expect(steps[6]).toHaveTextContent("Reviewer · In every round");
  await expect(steps[6]).toHaveTextContent("A team member's verdict · Back to: Fixes");
  await expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
  await expect(args.onViewChange).not.toHaveBeenCalled();
});

export const PhoneGraph = Phone.extend({ args: { view: "graph" } });

PhoneGraph.test("Opens the graph when the address asks for it", async ({ canvas }) => {
  await expect(await canvas.findByRole("button", { name: /^Review/ })).toBeInTheDocument();
  await expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});
