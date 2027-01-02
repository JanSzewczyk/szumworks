import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { expect, screen, spyOn, waitFor } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";
import { storyRouter, withRouter } from "#.storybook/with-router";

import { BUILT_IN, loadFlows, SHORTER, withTask } from "../test/story-data";
import { FlowEditPage } from "./flow-edit-page";

const meta = preview.meta({
  args: { fallback: "Nothing to edit", flowId: RunFlow.TASK },
  async beforeEach() {
    loadFlows(BUILT_IN);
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
  parameters: { layout: "padded" }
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

export const BuiltIn = meta.story({});

BuiltIn.test("Edits only the steps that do not protect the user", async ({ canvas, userEvent }) => {
  const save = canvas.getByRole("button", { name: "Save flow" });
  await expect(save).toBeDisabled();
  await expect(canvas.queryByRole("button", { name: /^Remove step: (Gate|Your decision|Publishing)/ })).toBeNull();
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await expect(save).toBeEnabled();
  await userEvent.click(canvas.getByRole("button", { name: "Add a step: Tests" }));
  await expect(save).toBeDisabled();
});

BuiltIn.test("Saves the draft over the version it started from and leads back", async ({ canvas, userEvent }) => {
  const fetch = answer(withTask(SHORTER));
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("combobox", { name: "Rounds of fixes" }));
  await userEvent.click(await screen.findByRole("option", { name: "2" }));
  /** Saved somewhere else meanwhile. */
  loadFlows(withTask(builtInContent(RunFlow.TASK)));
  await userEvent.click(await canvas.findByRole("button", { name: "Save flow" }));
  await waitFor(() => expect(storyRouter.history.location.pathname).toBe("/flows/task"));
  await expect(sent(fetch)).toEqual({ body: { basedOn: 0, content: SHORTER }, path: "/api/flows/task" });
});

BuiltIn.test("Leads back without saving", async ({ canvas, userEvent }) => {
  const fetch = answer(BUILT_IN);
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("link", { name: "Cancel" }));
  await waitFor(() => expect(storyRouter.history.location.pathname).toBe("/flows/task"));
  await expect(fetch).not.toHaveBeenCalled();
});

BuiltIn.test("Says why it was not saved and keeps the draft", async ({ canvas, userEvent }) => {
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

BuiltIn.test("Cannot be saved twice at once", async ({ canvas, userEvent }) => {
  spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => undefined));
  await userEvent.click(canvas.getByRole("button", { name: "Remove step: Tests" }));
  await userEvent.click(canvas.getByRole("button", { name: "Save flow" }));
  await waitFor(() => expect(canvas.getByRole("button", { name: /Save flow/ })).toBeDisabled());
});

export const WithVersions = meta.story({ beforeEach: () => loadFlows(withTask(SHORTER)) });

WithVersions.test("Shows an earlier version and comes back to the draft", async ({ canvas, userEvent }) => {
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

WithVersions.test("Restores an earlier version and leads back", async ({ canvas, userEvent }) => {
  const fetch = answer(withTask(builtInContent(RunFlow.TASK), SHORTER));
  await userEvent.click(canvas.getByRole("combobox", { name: "Version" }));
  await userEvent.click(await screen.findByRole("option", { name: "0, built in" }));
  await userEvent.click(await canvas.findByRole("button", { name: "Restore this version" }));
  await waitFor(() => expect(storyRouter.history.location.pathname).toBe("/flows/task"));
  await expect(sent(fetch)).toEqual({ body: { version: 0 }, path: "/api/flows/task/restore" });
});

export const Phone = WithVersions.extend({ globals: { viewport: { value: "mobile1" } } });

Phone.test("Edits without a table", async ({ canvas, userEvent }) => {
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
