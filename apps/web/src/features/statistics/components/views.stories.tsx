import type { Statistics } from "@szumworks/shared/schemas/statistics";
import { expect, screen } from "storybook/test";
import preview from "#.storybook/preview";
import { withRouter } from "#.storybook/with-router";

import { RunsContext } from "./runs-context";
import { FixesView } from "./views";

const RUN = { costUsd: 0.4, createdAt: "2026-03-02T10:00:00.000Z", projectName: "store", status: "merged" } as const;

const STATISTICS: Statistics = {
  attention: [],
  configs: [],
  fixes: [
    {
      fixed: { hits: ["a"], runs: ["a", "b"] },
      memberId: "dev",
      model: "sonnet",
      name: "Developer",
      notes: { runs: ["a", "b"], value: 2 },
      rounds: { runs: ["a", "b"], value: 0.5 }
    }
  ],
  flows: [],
  options: { configs: [], members: [], models: [], modules: [], projects: [] },
  quality: [],
  reviewers: [],
  runs: { a: { ...RUN, title: "Add tax" }, b: { ...RUN, title: "Add shipping" } },
  stops: [],
  total: 2
};

const meta = preview.meta({
  args: { statistics: STATISTICS },
  component: FixesView,
  decorators: [
    withRouter,
    (Story) => (
      <RunsContext value={STATISTICS.runs}>
        <Story />
      </RunsContext>
    )
  ]
});

export const Fixes = meta.story({});

Fixes.test("Leads from a number to its runs", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Show runs: 50% (1 of 2)" }));
  await expect(await screen.findByRole("link", { name: "Add tax" })).toHaveAttribute("href", "/runs/a");
});

export const Nothing = meta.story({ args: { statistics: { ...STATISTICS, fixes: [] } } });
