import { expect } from "storybook/test";
import preview from "#.storybook/preview";

import { HAIKU_VARIANT, variant } from "../test/story-data";
import { VariantResults } from "./variant-results";

const meta = preview.meta({
  args: { variants: [variant(), HAIKU_VARIANT] },
  component: VariantResults
});

export const Compared = meta.story({});

Compared.test("Gives the number of trials next to every share", async ({ canvas }) => {
  await expect(canvas.getByText("50% (2 of 4)")).toBeVisible();
  await expect(canvas.getByText("75% (3 of 4)")).toBeVisible();
  await expect(canvas.getByText("Developer: model sonnet → haiku")).toBeVisible();
});

export const NothingCounted = meta.story({
  args: {
    variants: [variant({ result: { costUsd: null, counted: 0, durationMs: null, passed: 0, rounds: null } })]
  }
});
