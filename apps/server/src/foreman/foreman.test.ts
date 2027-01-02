import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import { RunStatus } from "@szumworks/shared/types/run";
import { inputOf } from "@szumworks/shared/utils/task";
import { expect, test } from "vitest";
import { runCosts } from "#db/schema";
import {
  addMember,
  addProject,
  addTask,
  decide,
  details,
  held,
  newEngine,
  ok,
  openProject,
  run,
  startWorld,
  taskState,
  world,
  writes
} from "#engine/test-world";

startWorld();

const MINUTE = 60_000;
const greets = writes("app/a.txt", "good morning\n");

function setLimits(limits: Partial<FactoryLimits>): void {
  ok(world.foreman.saveLimits({ ...DEFAULT_FACTORY_LIMITS, ...limits }));
}

/** Everything the foreman starts in one look, in the order it did. */
async function look(): Promise<Array<string>> {
  const before = new Set(ok(world.engine.list()).map((item) => item.id));
  const started: Array<string> = [];
  const unsubscribe = world.engine.subscribe(({ runId }) => {
    if (!(before.has(runId) || started.includes(runId))) started.push(runId);
  });
  await world.foreman.look();
  unsubscribe();
  return started;
}

function titles(ids: ReadonlyArray<string>): Array<string> {
  return ids.map((id) => details(id).run.task.title);
}

async function settle(): Promise<void> {
  for (const { id } of ok(world.engine.list())) await world.engine.idle(id);
}

function statuses(): Array<RunStatus> {
  return ok(world.engine.list()).map((item) => item.status);
}

function switchOn(): void {
  openProject();
  ok(world.foreman.switchTo(true));
}

test("a new installation has the factory off, with the limits of the plan and no budget", async () => {
  openProject();

  expect(ok(world.foreman.state())).toMatchObject({
    enabled: false,
    limits: { dailyBudgetUsd: null, maxFixRounds: 2, maxReviewsPerProject: 2, maxRuns: 2, maxRunsPerProject: 1 },
    spentTodayUsd: 0,
    suggestedBudgetUsd: null,
    waiting: [{ reason: "factory-off" }]
  });
  expect(await look()).toEqual([]);
});

test("the foreman takes a ready task by itself and the card follows the run", async () => {
  switchOn();
  const { release, work } = held(greets);
  world.script.developer = [work];

  const [id = ""] = await look();
  expect(details(id).run).toMatchObject({ flow: "task", status: RunStatus.RUNNING });
  expect(taskState()).toBe("doing");

  release();
  await world.engine.idle(id);
  expect(taskState()).toBe("review");
});

test("the highest priority goes first, then the oldest", async () => {
  switchOn();
  setLimits({ maxReviewsPerProject: 20, maxRuns: 20, maxRunsPerProject: 20 });
  world.time += MINUTE;
  addTask("Newer");
  world.time += MINUTE;
  addTask("Low", { priority: "low" });
  world.time += MINUTE;
  addTask("Urgent", { priority: "high" });

  expect(ok(world.foreman.state()).waiting).toMatchObject([
    { priority: "high", title: "Urgent" },
    { priority: "medium", title: "Polite greeting" },
    { priority: "medium", title: "Newer" },
    { priority: "low", title: "Low" }
  ]);
  expect(titles(await look())).toEqual(["Urgent", "Polite greeting", "Newer", "Low"]);
  await settle();
});

test.each([
  ["the project is off", { enabled: false }, {}, "project-off"],
  ["the line is off", { enabled: true }, { features: false }, "line-off"]
])("nothing starts when %s", async (_, { enabled }, lines, reason) => {
  switchOn();
  const { projectId } = world.task;
  const service = { enabled, lines: { discovery: false, features: true, maintenance: true, ...lines } };
  ok(world.foreman.serve(projectId, service));

  expect(await look()).toEqual([]);
  expect(ok(world.foreman.state()).waiting[0]?.reason).toBe(reason);
});

test("nothing starts on a gate that is not green, or on a line that only reports", async () => {
  switchOn();
  const { folderState, id, remoteUrl, status, ...input } = ok(world.projects.find(world.task.projectId));
  ok(world.projects.update(id, { ...input, prepareCommand: "touch deps other" }, remoteUrl));
  expect(ok(world.foreman.state()).waiting[0]?.reason).toBe("gate-not-green");
  expect(await look()).toEqual([]);

  openProject();
  const lines = { ...input.lines, features: { enabled: true, level: 0 } };
  ok(world.projects.update(id, { ...input, lines, prepareCommand: "touch deps other" }, remoteUrl));
  expect(ok(world.foreman.state()).waiting[0]?.reason).toBe("line-off");
  expect(await look()).toEqual([]);
});

test("one run per project, and two in the whole factory", async () => {
  switchOn();
  addTask("Second here");
  const other = addProject("other");
  addTask("In the other project", { projectId: other });
  const third = addProject("third");
  addTask("In the third project", { projectId: third });
  const { release, work } = held(greets);
  world.script.developer = [work];

  const started = await look();
  expect(titles(started)).toEqual(["Polite greeting", "In the other project"]);
  expect(ok(world.foreman.state()).activeRunIds).toHaveLength(2);
  expect(ok(world.foreman.state())).toMatchObject({
    activeRunIds: expect.arrayContaining(started),
    waiting: [
      { reason: "project-runs", title: "Second here" },
      { reason: "runs", title: "In the third project" }
    ]
  });
  expect(await look()).toEqual([]);

  release();
  await settle();
});

test("changes waiting for the user stop new ones, and a decision lets the next one in", async () => {
  switchOn();
  addTask("Second");
  addTask("Third");

  await look();
  await settle();
  await look();
  await settle();
  expect(statuses()).toEqual([RunStatus.WAITING_DECISION, RunStatus.WAITING_DECISION]);
  expect(await look()).toEqual([]);
  expect(ok(world.foreman.state())).toMatchObject({
    activeRunIds: [],
    waiting: [{ reason: "reviews", title: "Third" }]
  });

  await decide(ok(world.engine.list())[0]?.id ?? "", "discard");
  expect(titles(await look())).toEqual(["Third"]);
  await settle();
});

test("a change under way counts as a review, so a higher limit of runs cannot overshoot", async () => {
  switchOn();
  setLimits({ maxReviewsPerProject: 2, maxRuns: 20, maxRunsPerProject: 20 });
  addTask("Second");
  addTask("Third");

  expect(await look()).toHaveLength(2);
  await settle();
  expect(statuses()).toEqual([RunStatus.WAITING_DECISION, RunStatus.WAITING_DECISION]);
});

test("two starts at the same moment leave one run, whoever asks", async () => {
  switchOn();
  const second = addTask("Second");
  const { release, work } = held(greets);
  world.script.developer = [work];

  const [first, other] = await Promise.all([
    world.engine.start(world.task.id),
    world.engine.start(second.id),
    world.foreman.look()
  ]);

  expect([first, other].filter(([error]) => error === null)).toHaveLength(1);
  expect([first, other].find(([error]) => error)?.[0]?.message).toContain("(1)");
  expect(statuses()).toEqual([RunStatus.RUNNING]);
  release();
  await settle();
});

test("a start by hand works with everything switched off, but not over a limit", async () => {
  const second = addTask("Second");
  const { release, work } = held(greets);
  world.script.developer = [work];

  const { id } = ok(await world.engine.start(world.task.id));
  const [error] = await world.engine.start(second.id);

  expect(error?.message).toBe("W tym projekcie trwa już tyle przebiegów, na ile pozwala limit (1)");
  expect(ok(world.tasks.list()).find((task) => task.id === second.id)?.state).toBe("ready");
  release();
  await world.engine.idle(id);
});

test("switching off during the preflight stops the start, and the run under way finishes", async () => {
  switchOn();
  const { release, work } = held(greets);
  world.script.developer = [work];
  const [id = ""] = await look();
  const other = addProject("other");
  addTask("Too late", { projectId: other });

  const looking = world.foreman.look();
  ok(world.foreman.switchTo(false));
  await looking;

  expect(statuses()).toEqual([RunStatus.RUNNING]);
  release();
  await world.engine.idle(id);
  expect(details(id).run.status).toBe(RunStatus.WAITING_DECISION);
});

test("after a restart in the middle the run goes on and still holds its place", async () => {
  switchOn();
  addTask("Second");
  const { work } = held(greets);
  world.script.developer = [work, greets];
  const [id = ""] = await look();
  await world.engine.close();

  const { release, work: again } = held(greets);
  world.script.developer = [again];
  world.engine = newEngine();
  expect(await look()).toEqual([]);
  await world.engine.recover();
  expect(await look()).toEqual([]);
  expect(statuses()).toEqual([RunStatus.RUNNING]);

  release();
  await world.engine.idle(id);
  expect(details(id).run).toMatchObject({ failure: null, status: RunStatus.WAITING_DECISION });
});

test("a change sent back waits for a place instead of going over the limit", async () => {
  switchOn();
  const id = await run();
  const second = addTask("Second");
  const { release, work } = held(writes("app/b.txt", "second\n"));
  world.script.developer = [work, writes("app/a.txt", "good evening\n")];
  const { id: other } = ok(await world.engine.start(second.id));

  ok(
    await world.engine.decide(id, { kind: "send-back", openedAt: new Date(world.time).toISOString(), reason: "More" })
  );
  expect(details(id)).toMatchObject({ hold: "project-runs", run: { status: RunStatus.WAITING_SLOT } });
  expect(taskState()).toBe("doing");

  release();
  await world.engine.idle(other);
  await world.engine.idle(id);
  expect(details(id).run.status).toBe(RunStatus.WAITING_DECISION);
  expect(details(id).steps.some((step) => step.kind === "fixes")).toBe(true);
});

test("an approved change is published at a limit too", async () => {
  switchOn();
  const id = await run();
  const second = addTask("Second");
  const { release, work } = held(greets);
  world.script.developer = [work];
  const { id: other } = ok(await world.engine.start(second.id));

  await decide(id, "approve");

  expect(details(id).run.status).toBe(RunStatus.PUBLISHED);
  release();
  await world.engine.idle(other);
});

test("the budget stops new runs until the next day, also for a step that began the day before", async () => {
  switchOn();
  setLimits({ dailyBudgetUsd: 0.25 });
  world.time = new Date(2027, 0, 5, 23, 50).getTime();
  const { release, work } = held(greets);
  world.script.developer = [work];
  const [id = ""] = await look();

  world.time = new Date(2027, 0, 6, 0, 10).getTime();
  expect(ok(world.foreman.state()).spentTodayUsd).toBe(0);
  release();
  await world.engine.idle(id);
  /** The builder's session ended today, and so did the tester's and the reviewer's. */
  expect(ok(world.foreman.state()).spentTodayUsd).toBeCloseTo(0.3);

  addTask("Second");
  expect(await look()).toEqual([]);
  expect(ok(world.foreman.state()).waiting[0]?.reason).toBe("budget");
  const [error] = await world.engine.start(ok(world.foreman.state()).waiting[0]?.taskId ?? "");
  expect(error?.message).toContain("Dzienny budżet");

  world.time = new Date(2027, 0, 7, 0, 0).getTime();
  expect(titles(await look())).toEqual(["Second"]);
  await settle();
});

test("a session that goes on after midnight costs on both days", async () => {
  world.time = new Date(2027, 0, 5, 23, 50).getTime();
  world.script.developer = [() => ({ kind: "result", output: question() }), greets];
  const id = await run();
  expect(world.runs.spentSince(new Date(2027, 0, 5))).toBeCloseTo(0.1);

  world.time = new Date(2027, 0, 6, 8).getTime();
  const [asked] = details(id).questions;
  ok(world.engine.answer(id, { answer: "Yes", questionId: asked?.id ?? "" }));
  await world.engine.idle(id);

  expect(world.runs.spentSince(new Date(2027, 0, 6))).toBeCloseTo(0.3);
  expect(details(id).run.costUsd).toBeCloseTo(0.4);
});

function question() {
  return { changedFiles: [], criteria: [], findings: [], notes: "", question: "Which?", status: "question" };
}

test("after ten runs the dearest day is suggested as the budget", () => {
  const { orm } = world.storage.database;
  function spend(run: number, day: number, costUsd: number): void {
    const values = { at: new Date(2027, 0, day, 12), costUsd, runId: `run-${run}`, stepId: "s" };
    orm.insert(runCosts).values(values).run();
  }
  for (let index = 1; index <= 9; index += 1) spend(index, index, 1);
  expect(ok(world.foreman.state()).suggestedBudgetUsd).toBeNull();
  spend(10, 9, 2.4);
  expect(ok(world.foreman.state()).suggestedBudgetUsd).toBe(4);
});

test("a task that cannot start does not hold up the others, and is not tried every minute", async () => {
  switchOn();
  const member = addMember("reviewer", "Not a developer");
  addTask("Broken", { memberId: member.id, priority: "high" });

  expect(titles(await look())).toEqual(["Polite greeting"]);
  await settle();
  const [broken] = ok(world.foreman.state()).waiting;
  expect(broken).toMatchObject({ reason: "refused", title: "Broken" });
  expect(broken?.detail).toContain("Not a developer");
});

test("a task goes to the developer it names, and to no one else when they are switched off", async () => {
  openProject();
  const named = addMember("developer", "Zofia");
  const task = addTask("For Zofia", { memberId: named.id });
  const { id } = ok(await world.engine.start(task.id));
  await world.engine.idle(id);
  expect(details(id).steps.find((step) => step.kind === "build")?.memberName).toBe("Zofia");
  await decide(id, "discard");

  const again = addTask("Again for Zofia", { memberId: named.id });
  const { baseMissing, id: _, missingModules, origins, projectId, settings, versions, ...input } = named;
  const project = ok(world.projects.find(projectId));
  ok(
    world.team.updateMember(
      named.id,
      project,
      { ...input, enabled: false },
      {
        entries: [],
        errors: [],
        sources: [],
        unreadPlugins: []
      }
    )
  );
  const [error] = await world.engine.start(again.id);
  expect(error?.message).toContain("Zofia");
});

test("the column of a task with an open run cannot be changed by hand", async () => {
  const id = await run();
  const { id: taskId } = world.task;
  const input = inputOf(world.task);

  expect(world.tasks.update(taskId, { ...input, state: "done" })[0]?.message).toContain("otwarty przebieg");
  expect(ok(world.tasks.update(taskId, { ...input, priority: "high", state: "review" })).priority).toBe("high");

  await decide(id, "discard");
  expect(ok(world.tasks.update(taskId, { ...input, state: "ready" })).state).toBe("ready");
});
