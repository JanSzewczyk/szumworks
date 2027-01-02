import { QueryClientProvider } from "@tanstack/react-query";
import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { queryClient } from "~/lib/query-client";
import { evaluation, HAIKU_VARIANT, variant } from "../test/story-data";
import { Decision } from "./decision";

const meta = preview.meta({
  args: { evaluation: { ...evaluation({ status: "done" }), results: [] } },
  component: Decision,
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <Story />
      </QueryClientProvider>
    )
  ]
});

export const Open = meta.story({});

Open.test("Offers the switch and keeping the team", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Switch to variant 2" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Keep the current team" })).toBeVisible();
});

export const Applied = meta.story({
  args: {
    evaluation: {
      ...evaluation({
        choice: { at: "2026-03-03T10:00:00.000Z", kind: "applied", note: "Cheaper", undoneAt: null, variant: 1 },
        status: "done",
        variants: [variant(), HAIKU_VARIANT]
      }),
      results: []
    }
  }
});

Applied.test("Can be taken back", async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "Restore the previous team" })).toBeVisible();
  await expect(canvas.queryByRole("button", { name: "Switch to variant 2" })).toBeNull();
});
