import { HoldReason } from "@szumworks/shared/types/factory";
import { isOnHold } from "@szumworks/shared/utils/factory";
import { expect, test } from "vitest";

test("a task that only waits for its turn is in the queue", () => {
  expect(isOnHold(null)).toBe(false);
  expect(Object.values(HoldReason).filter((reason) => !isOnHold(reason))).toEqual([
    "factory-off",
    "project-runs",
    "runs",
    "slice"
  ]);
});
