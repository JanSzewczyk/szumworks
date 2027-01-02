import type { Check } from "@szumworks/shared/schemas/check";
import { describe, expect, test } from "vitest";

import { scheduleMark } from "./schedule-mark";

function check(values: Partial<Check>): Check {
  return {
    enabled: true,
    intervalMinutes: 60,
    kind: "ci",
    lastRunAt: null,
    message: "",
    nextRunAt: null,
    outcome: "ok",
    projectId: "store",
    running: false,
    runningSince: null,
    taskId: null,
    ...values
  };
}

describe("scheduleMark", () => {
  test("says nothing while all is well or nothing has run", () => {
    expect(scheduleMark([check({}), check({ outcome: null })])).toBeNull();
  });

  test("puts a running check before any result", () => {
    const running = check({ running: true, runningSince: "2026-03-02T10:00:00.000Z" });

    expect(scheduleMark([check({ outcome: "problem" }), running])).toBe("running");
  });

  test("does not take a check that waits for its turn for a running one", () => {
    expect(scheduleMark([check({ running: true })])).toBeNull();
    expect(scheduleMark([check({ outcome: "problem", running: true })])).toBe("problem");
  });

  test("puts a problem before a check that could not run", () => {
    expect(scheduleMark([check({ outcome: "unknown" }), check({ outcome: "problem" })])).toBe("problem");
    expect(scheduleMark([check({ outcome: "unknown" })])).toBe("unknown");
  });

  test("leaves out the results of checks that are off", () => {
    expect(scheduleMark([check({ enabled: false, outcome: "problem" })])).toBeNull();
  });
});
