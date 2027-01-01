import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { expect, test } from "vitest";

import { FactoryFormSchema, toFactoryFields } from "./factory-values";

function budget(dailyBudgetUsd: string) {
  const parsed = FactoryFormSchema.safeParse({ ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd });
  return parsed.success ? parsed.data.dailyBudgetUsd : "invalid";
}

test("an empty budget is no budget, and text that is not an amount is refused", () => {
  expect(budget(" ")).toBeNull();
  expect(budget("2,5")).toBe(2.5);
  expect([budget("0"), budget("-1"), budget("a lot")]).toEqual(["invalid", "invalid", "invalid"]);
});

test("the form shows what is saved", () => {
  expect(toFactoryFields(DEFAULT_FACTORY_LIMITS).dailyBudgetUsd).toBe("");
  expect(toFactoryFields({ ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd: 3 }).dailyBudgetUsd).toBe("3");
});
