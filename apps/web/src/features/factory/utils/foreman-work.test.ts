import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { describe, expect, test } from "vitest";

import { factoryState } from "~/test/factory-story-data";
import { project, routine, runSummary, task, waitingTask } from "../test/story-data";
import { foremanWork, type HeldTask, holdFacts, lastRuns, priorityOf } from "./foreman-work";

const NOW = new Date("2026-03-02T12:00:00.000Z");
const NOTHING = { routines: [], runs: [] };

function held(reason: HeldTask["reason"]): HeldTask {
  return { ...waitingTask(), reason };
}

describe("the work of the foreman", () => {
  test("only the runs the server names take a place, oldest first", () => {
    const runs = [
      runSummary({ createdAt: "2026-03-02T11:00:00.000Z", id: "later" }),
      runSummary({ id: "publishing" }),
      runSummary({ createdAt: "2026-03-02T09:00:00.000Z", id: "earlier" })
    ];
    const limits = { ...factoryState().limits, maxRuns: 3 };
    const work = foremanWork(factoryState({ activeRunIds: ["later", "earlier"], limits }), { ...NOTHING, runs }, NOW);

    expect(work.active.map(({ id }) => id)).toEqual(["earlier", "later"]);
    expect(work.free).toBe(1);
  });

  test("no place is free above a lowered limit or with the factory off", () => {
    const limits = { ...factoryState().limits, maxRuns: 1 };

    expect(foremanWork(factoryState({ activeRunIds: ["a", "b"], limits }), NOTHING, NOW).free).toBe(0);
    expect(foremanWork(factoryState({ enabled: false }), NOTHING, NOW).free).toBe(0);
  });

  test("the queue holds what starts by itself: tasks, due recurring work and runs that wait for a place", () => {
    const waiting = [waitingTask(), waitingTask({ reason: "runs" }), waitingTask({ reason: "budget", taskId: "held" })];
    const routines = [
      routine(),
      routine({ nextRunAt: "2026-03-03T10:00:00.000Z" }),
      routine({ enabled: false }),
      routine({ nextRunAt: null })
    ];
    const work = foremanWork(
      factoryState({ waiting }),
      { routines, runs: [runSummary({ status: "waiting-slot" }), runSummary({})] },
      NOW
    );

    expect(work.queued).toBe(4);
    expect(work.held.map(({ taskId }) => taskId)).toEqual(["held"]);
  });

  test("with the factory off every task is in the queue", () => {
    const waiting = [waitingTask({ reason: "factory-off" }), waitingTask({ reason: "factory-off" })];

    expect(foremanWork(factoryState({ enabled: false, waiting }), NOTHING, NOW)).toMatchObject({ held: [], queued: 2 });
  });
});

test("the last runs are the finished ones and those that wait for a decision, newest first", () => {
  const runs = [
    runSummary({ id: "working", updatedAt: "2026-03-02T11:59:00.000Z" }),
    runSummary({ finishedAt: "2026-03-02T08:00:00.000Z", id: "oldest", status: "merged" }),
    runSummary({ finishedAt: "2026-03-02T09:00:00.000Z", id: "reported", status: "reported" }),
    runSummary({
      currentStep: { kind: "decision", memberId: null, memberName: null, startedAt: "2026-03-02T09:30:00.000Z" },
      id: "decision",
      status: "waiting-decision",
      updatedAt: "2026-03-02T11:59:00.000Z"
    }),
    runSummary({ finishedAt: "2026-03-02T10:00:00.000Z", id: "closed", status: "closed" })
  ];

  expect(lastRuns(runs).map(({ id }) => id)).toEqual(["closed", "decision", "reported"]);
});

test("recurring work has no priority, and that of a removed task is not known", () => {
  const tasks = [task({ id: "task", priority: "low" })];

  expect(priorityOf(runSummary({}), tasks)).toBe("low");
  expect(priorityOf(runSummary({ flow: "dead-code" }), tasks)).toBeNull();
  expect(priorityOf(runSummary({ taskId: "gone" }), tasks)).toBeUndefined();
});

describe("why a task is on hold", () => {
  test("a full limit of changes counts only those the user can act on, in the same project", () => {
    const runs = [
      runSummary({ id: "decision", status: "waiting-decision" }),
      runSummary({ ci: "passed", id: "merge", status: "published" }),
      runSummary({ ci: "pending", id: "checked", status: "published" }),
      runSummary({ id: "building" }),
      runSummary({ flow: "feature", id: "plan", status: "waiting-decision" }),
      runSummary({ id: "elsewhere", projectId: "other", status: "waiting-decision" })
    ];
    const facts = holdFacts(held("reviews"), { projects: [project()], runs, tasks: [] });

    expect(facts.changes.map(({ id }) => id)).toEqual(["decision", "merge"]);
  });

  test("a line that is on does not serve the task because of its level", () => {
    const tasks = [task({ id: "waiting", line: "features" })];
    const on = project({ lines: { ...DEFAULT_LINES, features: { enabled: true, level: 0 } } });
    const off = project({ lines: { ...DEFAULT_LINES, features: { enabled: false, level: 1 } } });

    expect(holdFacts(held("line-off"), { projects: [on], runs: [], tasks })).toMatchObject({
      isReportOnly: true,
      line: "features"
    });
    expect(holdFacts(held("line-off"), { projects: [off], runs: [], tasks }).isReportOnly).toBe(false);
    expect(holdFacts(held("line-off"), { projects: [off], runs: [], tasks: [] }).line).toBeNull();
  });
});
