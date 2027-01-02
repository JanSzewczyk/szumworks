import type { Improvement } from "@szumworks/shared/improvement";
import { expect, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withQuery } from "#.storybook/with-query";

import { ProposalSection } from "./proposal-section";

const improvement: Improvement = {
  createdAt: "2026-03-02T10:00:00.000Z",
  decidedAt: null,
  evidence: [
    {
      id: "issue:12",
      source: "issue",
      text: "Export the cart as CSV",
      url: "https://github.com/acme/store/issues/12"
    },
    { id: "history:src/cart.ts", source: "history", text: "src/cart.ts was repaired 4 times in 180 days", url: null }
  ],
  id: "improvement",
  projectId: "store",
  runId: "run",
  size: "small",
  state: "proposed",
  taskId: "task",
  title: "Export the cart"
};

const meta = preview.meta({
  args: { improvement, onAnswered: () => undefined },
  component: ProposalSection,
  decorators: [withQuery]
});

export const Waiting = meta.story({});

Waiting.test("Asks before a proposal is rejected", async ({ canvas, userEvent }) => {
  await expect(canvas.getByRole("link", { name: "Export the cart as CSV" })).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "Reject" }));
  await expect(await screen.findByRole("alertdialog", { name: "Reject the proposal?" })).toBeInTheDocument();
});

export const Accepted = meta.story({ args: { improvement: { ...improvement, state: "accepted" } } });

Accepted.test("Keeps the evidence and asks nothing", async ({ canvas }) => {
  await expect(canvas.getByText(/repaired 4 times/)).toBeVisible();
  await expect(canvas.queryByRole("button")).toBeNull();
});
