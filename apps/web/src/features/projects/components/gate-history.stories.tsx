import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { gateRunSummary } from "../test/story-data";
import { GateHistory } from "./gate-history";

const meta = preview.meta({
  args: {
    runs: [
      gateRunSummary({ id: "passed" }),
      gateRunSummary({
        commit: "b02c9e1aa",
        failedCommand: "npm ci && uv sync --locked --directory apps/api",
        id: "failed",
        status: "failed"
      }),
      gateRunSummary({ commit: "7d4f613aa", id: "unnamed", status: "failed" }),
      gateRunSummary({ commit: "9c1ab02aa", id: "interrupted", status: "interrupted" })
    ]
  },
  component: GateHistory
});

export const Runs = meta.story({});

Runs.test("Gives each run its result, commit and duration", async ({ canvas }) => {
  await expect(canvas.getByRole("table", { name: "Previous runs" })).toBeVisible();
  const [, passed, failed, unnamed, interrupted] = canvas.getAllByRole("row");
  await expect(passed).toHaveTextContent("Passed47b7e3231 s");
  await expect(failed).toHaveTextContent("npm ci && uv sync --locked --directory apps/api failed");
  await expect(unnamed).toHaveTextContent("Failed7d4f61331 s");
  await expect(interrupted).toHaveTextContent("Interrupted9c1ab02–");
});

export const Empty = meta.story({ args: { runs: [] } });

Empty.test("Shows nothing before there is an earlier run", async ({ canvas }) => {
  await expect(canvas.queryByRole("heading")).toBeNull();
  await expect(canvas.queryByRole("table")).toBeNull();
});
