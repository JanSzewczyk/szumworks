import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import * as React from "react";
import { expect, fn, screen, spyOn, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { storyRouter, withRouter } from "#.storybook/with-router";

import { BUILT_IN, loadFlowGraph, loadFlows, SHORTER, withTask } from "../test/story-data";
import { FlowEditPage } from "./flow-edit-page";

const meta = preview.meta({
  args: {
    fallback: "Nothing to edit",
    flowId: RunFlow.TASK,
    onStepChange: fn(),
    onViewChange: fn(),
    step: undefined,
    view: undefined
  },
  async beforeEach() {
    loadFlows(BUILT_IN);
    await loadFlowGraph();
    await storyRouter.navigate({ params: { flowId: RunFlow.TASK }, to: "/flows/$flowId/edit" });
  },
  component: FlowEditPage,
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
      <FlowEditPage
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

/** Answers a change with the task, and the list with all flows. */
function answer(flows: ReadonlyArray<EditedFlow>) {
  return spyOn(globalThis, "fetch").mockImplementation((_, init) =>
    Promise.resolve(Response.json(init?.method === "GET" ? flows : flows.find(({ flow }) => flow === RunFlow.TASK)))
  );
}

function sent(fetch: ReturnType<typeof answer>): { path: unknown; body: unknown } {
  const [path, init] = fetch.mock.calls.find(([, options]) => options?.method !== "GET") ?? [];
  return { body: JSON.parse(String(init?.body)), path };
}

export const List = meta.story({ args: { view: "list" } });

List.test("Edits only the steps that do not protect the user", async ({ canvas, userEvent }) => {
  const save = canvas.getByRole("button", { name: "Save flow" });
  await expect(save).toBeDisabled();
  await expect(canvas.queryByRole("button", { name: /^Remove step: (Gate|Your decision|Publishing)/ })).toBeNull();
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await expect(save).toBeEnabled();
  await userEvent.click(canvas.getByRole("button", { name: "Add a step: Tests" }));
  await expect(save).toBeDisabled();
});

List.test("Saves the draft over the version it started from and leads back", async ({ canvas, userEvent }) => {
  const fetch = answer(withTask(SHORTER));
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("combobox", { name: "Rounds of fixes" }));
  await userEvent.click(await screen.findByRole("option", { name: "2" }));
  /** Saved somewhere else meanwhile. */
  loadFlows(withTask(builtInContent(RunFlow.TASK)));
  await userEvent.click(await canvas.findByRole("button", { name: "Save flow" }));
  await waitFor(() => expect(storyRouter.history.location.href).toBe("/flows/task?view=list"));
  await expect(sent(fetch)).toEqual({ body: { basedOn: 0, content: SHORTER }, path: "/api/flows/task" });
});

List.test("Leads back to the same view without saving", async ({ canvas, userEvent }) => {
  const fetch = answer(BUILT_IN);
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("link", { name: "Cancel" }));
  await waitFor(() => expect(storyRouter.history.location.href).toBe("/flows/task?view=list"));
  await expect(fetch).not.toHaveBeenCalled();
});

List.test("Says why it was not saved and keeps the draft", async ({ canvas, userEvent }) => {
  spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({ message: "Someone has changed this flow." }, { status: 409 })
  );
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("button", { name: "Save flow" }));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("Someone has changed this flow.");
  await expect(canvas.queryByRole("row", { name: /^Tests/ })).not.toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeEnabled();
  await expect(storyRouter.history.location.pathname).toBe("/flows/task/edit");
});

List.test("Cannot be saved twice at once", async ({ canvas, userEvent }) => {
  spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => undefined));
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("button", { name: "Save flow" }));
  await waitFor(() => expect(canvas.getByRole("button", { name: /Save flow/ })).toBeDisabled());
});

export const ListWithVersions = List.extend({ beforeEach: () => loadFlows(withTask(SHORTER)) });

ListWithVersions.test("Shows an earlier version and comes back to the draft", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Review" }));
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: "0, built in" }));
  await expect(await canvas.findByRole("row", { name: /^Tests/ })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^Remove step/ })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("button", { name: "Save flow" })).not.toBeInTheDocument();
  await expect(canvas.getByRole("button", { name: "Restore this version" })).toBeVisible();
  await expect(canvas.getByRole("combobox", { name: "Rounds of fixes" })).toHaveTextContent("As in the factory limits");
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: /^1, .*\(current\)$/ }));
  await expect(await canvas.findByRole("button", { name: "Save flow" })).toBeEnabled();
  await expect(canvas.getByRole("row", { name: /^Gate Engine/ })).toBeVisible();
  await expect(canvas.queryByRole("row", { name: /^Review/ })).not.toBeInTheDocument();
});

ListWithVersions.test("Restores an earlier version and leads back", async ({ canvas, userEvent }) => {
  const fetch = answer(withTask(builtInContent(RunFlow.TASK), SHORTER));
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: "0, built in" }));
  await userEvent.click(await canvas.findByRole("button", { name: "Restore this version" }));
  await waitFor(() => expect(storyRouter.history.location.href).toBe("/flows/task?view=list"));
  await expect(sent(fetch)).toEqual({ body: { version: 0 }, path: "/api/flows/task/restore" });
});

List.test("Keeps the focus on a step that is moved", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Move up: Tests" }));
  await expect(canvas.getByRole("status")).toHaveTextContent("Step moved: Tests, now after: Gate before the change.");
  await expect(canvas.getByRole("button", { name: "Move up: Tests" })).toBeDisabled();
  await expect(canvas.getByRole("button", { name: "Move down: Tests" })).toHaveFocus();
});

List.test("Goes from a removed step to the button that adds it, and back", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Review" }));
  await expect(canvas.getByRole("status")).toHaveTextContent("Step removed: Review.");
  await expect(canvas.getByRole("button", { name: "Add a step: Review" })).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await expect(canvas.getByRole("status")).toHaveTextContent("Step added: Review, after: Gate.");
  await expect(canvas.getByRole("combobox", { name: "Who: Review" })).toHaveFocus();
});

export const Graph = meta.story({});

Graph.test("Has nowhere to add a step while nothing is missing", async ({ canvas }) => {
  await expect(await canvas.findByRole("button", { name: /^Review Reviewer/ })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^Add a step/ })).not.toBeInTheDocument();
  await expect(canvas.getByRole("heading", { name: "Whole flow" })).toBeVisible();
  await expect(canvas.getByRole("combobox", { name: "Rounds of fixes" })).toBeVisible();
});

Graph.test("Marks the steps that cannot be removed or moved", async ({ canvas }) => {
  await canvas.findByRole("button", { name: /^Review Reviewer/ });
  const names = canvas.getAllByRole("button", { name: /Always stays$/ }).map((step) => step.dataset.id);
  await expect(names).toEqual(["prepare", "baseline", "build", "gate", "fixes", "decision", "publish"]);
});

Graph.test("Changes who does a step and what its gate can do", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Review Reviewer/ }));
  await expect(canvas.queryByRole("combobox", { name: "Rounds of fixes" })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("combobox", { name: "Who: Review" }));
  await userEvent.click(await screen.findByRole("option", { name: "Architect" }));
  await userEvent.click(await canvas.findByRole("combobox", { name: "Gate: Review" }));
  await userEvent.click(await screen.findByRole("option", { name: "Advice for you" }));
  await expect(await canvas.findByRole("button", { name: "Review Architect · advice for you" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeEnabled();
});

Graph.test("Moves a step and keeps it selected", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Tests/ }));
  await userEvent.click(canvas.getByRole("button", { name: "Move up: Tests" }));
  await expect(canvas.getByRole("status")).toHaveTextContent("Step moved: Tests, now after: Gate before the change.");
  const tests = canvas.getByRole("button", { name: /^Tests/ });
  const build = canvas.getByRole("button", { name: /^Build/ });
  await expect(tests.getBoundingClientRect().bottom).toBeLessThan(build.getBoundingClientRect().top);
  await expect(tests).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.getByRole("button", { name: "Move up: Tests" })).toBeDisabled();
  await expect(canvas.getByRole("button", { name: "Move down: Tests" })).toHaveFocus();
});

Graph.test("Says why a step stays instead of giving controls", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Gate Engine/ }));
  await expect(canvas.getByText(/^Cannot be removed or moved/)).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^(Move|Remove)/ })).not.toBeInTheDocument();
});

Graph.test("Removes a step and adds it in another place with the keyboard", async ({ args, canvas, userEvent }) => {
  (await canvas.findByRole("button", { name: /^Tests/ })).focus();
  await userEvent.keyboard("{Enter}");
  canvas.getByRole("button", { name: "Remove step: Tests" }).focus();
  await userEvent.keyboard("{Enter}");
  await expect(args.onStepChange).toHaveBeenLastCalledWith(undefined);
  await expect(canvas.getByRole("status")).toHaveTextContent("Step removed: Tests.");
  await expect(canvas.getByRole("button", { name: "Add a step after: Build" })).toHaveFocus();
  await expect(canvas.getAllByRole("button", { name: /^Add a step/ })).toHaveLength(2);

  await userEvent.tab({ shift: true });
  await expect(canvas.getByRole("button", { name: /^Build/ })).toHaveFocus();
  await userEvent.tab({ shift: true });
  await expect(canvas.getByRole("button", { name: "Add a step after: Gate before the change" })).toHaveFocus();
  await userEvent.keyboard(" ");
  await expect(canvas.getByRole("heading", { name: "Add a step" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: /^Tests Writes/ })).toHaveFocus();

  await userEvent.keyboard("{Enter}");
  await expect(args.onStepChange).toHaveBeenLastCalledWith("tests");
  await expect(canvas.getByRole("status")).toHaveTextContent("Step added: Tests, after: Gate before the change.");
  await expect(canvas.getByRole("button", { name: /^Tests/ })).toHaveFocus();
  await expect(canvas.getByRole("button", { name: /^Tests/ })).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.queryByRole("button", { name: /^Add a step/ })).not.toBeInTheDocument();
});

export const GraphWithMissingStep = meta.story({ beforeEach: () => loadFlows(withTask(SHORTER)) });

GraphWithMissingStep.test("Gives the focus back to the place that is closed", async ({ canvas, userEvent }) => {
  const place = await canvas.findByRole("button", { name: "Add a step after: Build" });
  await userEvent.click(place);
  await expect(place).toHaveAttribute("aria-expanded", "true");
  await userEvent.keyboard("{Escape}");
  await expect(canvas.queryByRole("heading", { name: "Add a step" })).not.toBeInTheDocument();
  await expect(place).toHaveFocus();
  await userEvent.click(place);
  await userEvent.click(canvas.getByRole("button", { name: "Close" }));
  await expect(canvas.queryByRole("heading", { name: "Add a step" })).not.toBeInTheDocument();
  await expect(place).toHaveFocus();
});

GraphWithMissingStep.test("Shows a step instead of the open place", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "Add a step after: Build" }));
  await userEvent.click(canvas.getByRole("button", { name: /^Review/ }));
  await expect(canvas.getByRole("heading", { name: "Review" })).toBeVisible();
  await expect(canvas.queryByRole("heading", { name: "Add a step" })).not.toBeInTheDocument();
});

GraphWithMissingStep.test("Edits one draft in both views", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: /^Review/ }));
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Review" }));
  await userEvent.click(canvas.getByRole("tab", { name: "List" }));
  await expect(canvas.queryByRole("row", { name: /^Review/ })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Add a step: Tests" }));
  await userEvent.click(canvas.getByRole("tab", { name: "Graph" }));
  await expect(await canvas.findByRole("button", { name: /^Tests/ })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^Review/ })).not.toBeInTheDocument();
  await expect(canvas.getAllByRole("button", { name: /^Add a step/ })).toHaveLength(1);
});

GraphWithMissingStep.test("Only shows an earlier version", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: "0, built in" }));
  await expect(await canvas.findByRole("button", { name: "Restore this version" })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^Add a step/ })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("button", { name: /Always stays$/ })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: /^Tests/ }));
  await expect(canvas.getByRole("heading", { name: "Tests" })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: /^(Move|Remove)/ })).not.toBeInTheDocument();
  await expect(canvas.queryByRole("combobox")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Close" }));
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: /^1, .*\(current\)$/ }));
  await expect(await canvas.findByRole("button", { name: "Save flow" })).toBeVisible();
  await expect(canvas.getAllByRole("button", { name: /^Add a step/ })).toHaveLength(2);
});

/** Too little room next to the graph. */
export const PanelBelow = GraphWithMissingStep.extend({
  decorators: [
    (Story) => (
      <div className="w-200">
        <Story />
      </div>
    )
  ]
});

PanelBelow.test("Keeps an added step in sight", async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "Add a step after: Gate before the change" }));
  const option = canvas.getByRole("button", { name: /^Tests Writes/ });
  await waitFor(() => expect(option.getBoundingClientRect().bottom).toBeLessThan(window.innerHeight));
  await userEvent.click(option);
  await expect(await canvas.findByRole("heading", { name: "Tests" })).toBeInTheDocument();
  const step = canvas.getByRole("button", { name: /^Tests/ });
  await expect(step).toHaveFocus();
  await expect(step.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
  await expect(step.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
});

/** The flow has nobody who checks the app. */
export const UnknownStep = meta.story({ args: { step: RunStepKind.QA } });

UnknownStep.test("Ignores a step of another flow", async ({ args, canvas }) => {
  await expect(await canvas.findByRole("button", { name: /^Review/ })).toHaveAttribute("aria-pressed", "false");
  await expect(canvas.getByRole("combobox", { name: "Rounds of fixes" })).toBeVisible();
  await expect(args.onStepChange).not.toHaveBeenCalled();
});

export const Phone = meta.story({
  beforeEach: () => loadFlows(withTask(SHORTER)),
  globals: { viewport: { value: "mobile1" } }
});

Phone.test("Opens the list and edits without a table", async ({ args, canvas, userEvent }) => {
  await expect(canvas.getByRole("tab", { name: "List" })).toHaveAttribute("aria-selected", "true");
  await expect(args.onViewChange).not.toHaveBeenCalled();
  await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Review" }));
  await expect(canvas.getByRole("button", { name: "Save flow" })).toBeEnabled();
  await expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});

/** There is nothing to change in it. */
export const FixedFlow = meta.story({ args: { flowId: RunFlow.TRIAGE } });

FixedFlow.test("Shows the fallback", async ({ canvas }) => {
  await expect(canvas.getByText("Nothing to edit")).toBeVisible();
});

export const UnknownFlow = meta.story({ args: { flowId: "nope" } });

UnknownFlow.test("Shows the fallback", async ({ canvas }) => {
  await expect(canvas.getByText("Nothing to edit")).toBeVisible();
});
