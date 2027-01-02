import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import type { RoutineSettings } from "@szumworks/shared/schemas/routine";
import { type WorkItem, WorkListSchema } from "@szumworks/shared/schemas/work";
import { CheckKind } from "@szumworks/shared/types/check";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { RunStatus } from "@szumworks/shared/types/run";
import { inputOf } from "@szumworks/shared/utils/task";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";

import { runs } from "#db/schema";
import {
  addProject,
  addSkill,
  addTask,
  held,
  ok,
  openProject,
  run,
  startWorld,
  world,
  writes
} from "#engine/test-world";
import type { Probe } from "#scheduler/probes";
import { createScheduler, type Scheduler } from "#scheduler/scheduler";
import { createWork } from "#work/work";

startWorld();

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let scheduler: Scheduler;
/** Ends the check that began first and has not ended yet. */
let endCheck: () => Promise<void>;

/** As after a start of the server: with nothing in the queue of the guard. */
function newScheduler(): void {
  const ends: Array<(probe: Probe) => void> = [];
  scheduler = createScheduler({
    catalogFingerprint: () => "a",
    database: world.storage.database,
    now: () => new Date(world.time),
    order: world.order,
    probes: () => {
      const { promise, resolve } = Promise.withResolvers<Probe>();
      ends.push(resolve);
      return promise;
    },
    repository: world.projects,
    tasks: world.tasks
  });
  endCheck = async () => {
    ends.shift()?.({ outcome: "ok" });
    await turn();
  };
}

async function turn(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
}

function service() {
  const { engine, foreman, order, projects, routines, tasks } = world;
  return createWork({ engine, foreman, order, projects, routines, scheduler, tasks });
}

/** Everything the endpoint answers, as the page reads it. */
function items(): Array<WorkItem> {
  return WorkListSchema.parse(ok(service().list()));
}

function rows(): Array<[string, string]> {
  return items().map(({ state, title }) => [state, title]);
}

function shop(): string {
  return world.task.projectId;
}

function guard(projectId: string, kinds: ReadonlyArray<CheckKind>): void {
  for (const kind of kinds) ok(scheduler.configure(projectId, kind, { enabled: true, intervalMinutes: 60 }));
}

function plan(kind: RoutineKind, values: Partial<RoutineSettings> = {}): void {
  ok(world.foreman.configure(shop(), kind, { enabled: true, intervalDays: 7, memberId: null, ...values }));
}

function switchOn(): void {
  openProject();
  ok(world.foreman.switchTo(true));
}

beforeEach(newScheduler);

test("lists both agents: working, queued, on hold, planned", async () => {
  switchOn();
  const { release, work } = held(writes("app/a.txt", "good morning\n"));
  world.script.developer = [work];
  await world.foreman.look();
  const [started] = ok(world.engine.list());
  if (!started) throw new Error("setup failed");
  world.time += MINUTE;
  const waiting = addTask("Second", { priority: "high" });
  const other = addProject("other");
  const stuck = addTask("Stuck", { priority: "low", projectId: other });
  ok(world.projects.serve(other, { enabled: true, lines: { discovery: false, features: false, maintenance: true } }));
  plan("repository");
  ok(scheduler.runNow(shop(), CheckKind.CI));
  ok(scheduler.runNow(shop(), CheckKind.GATE));
  ok(scheduler.runNow(other, CheckKind.NAMES));
  await turn();
  guard(other, [CheckKind.DEPENDABOT]);

  const list = items();
  expect(list.map(({ key, state }) => [state, key])).toEqual([
    ["working", `run:${started.id}`],
    ["working", `check:${shop()}:ci`],
    ["working", `check:${shop()}:gate`],
    ["queued", `check:${other}:names`],
    ["queued", `routine:${shop()}:repository`],
    ["queued", `task:${waiting.id}`],
    ["on-hold", `task:${stuck.id}`],
    ["planned", `check:${other}:dependabot`]
  ]);
  expect(list[0]).toEqual({
    agent: "foreman",
    checkKind: null,
    detail: "",
    isPinned: false,
    key: `run:${started.id}`,
    kind: "task",
    plannedAt: null,
    priority: "medium",
    projectId: shop(),
    reason: null,
    runId: started.id,
    runStatus: "running",
    startedAt: started.currentStep?.startedAt,
    state: "working",
    step: started.currentStep?.kind,
    taskId: world.task.id,
    title: "Polite greeting"
  });
  expect(list[2]).toMatchObject({
    agent: "guard",
    checkKind: "gate",
    kind: "check",
    priority: "high",
    runId: null,
    startedAt: new Date(world.time).toISOString(),
    title: "Bramka na świeżej głównej gałęzi"
  });
  expect(list[4]).toMatchObject({ detail: "", kind: "routine", priority: null, reason: null, taskId: null });
  expect(list[5]).toMatchObject({ priority: "high", reason: "project-runs", startedAt: null });
  expect(list[6]).toMatchObject({ priority: "low", reason: "line-off" });
  expect(list[7]).toMatchObject({ plannedAt: new Date(world.time).toISOString(), startedAt: null });

  await endCheck();
  await endCheck();
  await endCheck();
  release();
  await world.engine.idle(started.id);
});

test("with the factory off all the foreman's work is in the queue, and the guard goes on", async () => {
  plan("repository");
  world.routines.postpone(shop(), "repository", "It said no");
  ok(world.projects.serve(shop(), { enabled: false, lines: { discovery: false, features: true, maintenance: true } }));
  ok(scheduler.runNow(shop(), CheckKind.CI));
  await turn();

  expect(items()).toMatchObject([
    { agent: "guard", state: "working" },
    { detail: "", kind: "routine", reason: "factory-off", state: "queued" },
    { kind: "task", reason: "factory-off", state: "queued" }
  ]);
  await endCheck();
});

test("a project that is off holds its tasks and plans no checks, but one started by hand still runs", async () => {
  switchOn();
  guard(shop(), [CheckKind.CI, CheckKind.NAMES]);
  ok(world.projects.serve(shop(), { enabled: false, lines: { discovery: false, features: true, maintenance: true } }));
  scheduler.tick();
  ok(scheduler.runNow(shop(), CheckKind.CI));
  await turn();

  expect(items()).toMatchObject([
    { checkKind: "ci", state: "working" },
    { reason: "project-off", state: "on-hold" }
  ]);
  await endCheck();
  expect(rows()).toEqual([["on-hold", "Polite greeting"]]);
});

test("a check that is off is not planned, and what it waits for by hand still shows", async () => {
  ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "idea" }));
  ok(scheduler.guard(shop(), true));
  ok(scheduler.guard(shop(), false));
  expect(rows()).toEqual([]);

  ok(scheduler.runNow(shop(), CheckKind.CI));
  ok(scheduler.runNow(shop(), CheckKind.SECURITY));
  await turn();
  expect(items().map(({ checkKind, state }) => [state, checkKind])).toEqual([
    ["working", "ci"],
    ["queued", "security"]
  ]);
  await endCheck();
  await endCheck();
});

test("a run that waits for room again goes first in the queue, with what it waits for", async () => {
  switchOn();
  const id = await run();
  const { release, work } = held(writes("app/b.txt", "hi\n"));
  world.script.developer = [work, writes("app/a.txt", "good evening\n")];
  addTask("Elsewhere", { projectId: addProject("other") });
  await world.foreman.look();
  addTask("Ready");
  plan("repository");
  ok(world.foreman.saveLimits({ ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd: 0.01 }));
  ok(await world.engine.decide(id, { kind: "send-back", openedAt: new Date(world.time).toISOString(), reason: "x" }));
  ok(world.foreman.switchTo(false));

  const list = items();
  expect(list.map(({ state, title }) => [state, title])).toEqual([
    ["working", "Elsewhere"],
    ["queued", "Polite greeting"],
    ["queued", "Ustawienia repozytorium"],
    ["queued", "Ready"]
  ]);
  expect(list[1]).toMatchObject({
    key: `run:${id}`,
    /** A task with this reason would be on hold. */
    reason: "budget",
    runId: id,
    runStatus: "waiting-slot",
    startedAt: null,
    taskId: world.task.id
  });
  release();
  for (const item of ok(world.engine.list())) await world.engine.idle(item.id);
});

test("a routine that could not start says why, and is not the same row as its earlier run", async () => {
  addSkill("code-quality:update-deps");
  switchOn();
  ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "idea" }));
  const { release, work } = held(writes("app/a.txt", "good morning\n"));
  world.script.developer = [work];
  plan("dependencies", { intervalDays: 1 });
  await world.foreman.look();
  const [started] = ok(world.engine.list());
  if (!started) throw new Error("setup failed");
  world.time += 2 * DAY;
  await world.foreman.look();

  const list = items();
  expect(list).toMatchObject([
    { key: `run:${started.id}`, kind: "routine", priority: null, state: "working", taskId: null },
    { key: `routine:${shop()}:dependencies`, kind: "routine", reason: null, runId: null, state: "queued" }
  ]);
  expect(list[1]?.detail).not.toBe("");
  expect(new Set(list.map(({ key }) => key)).size).toBe(2);
  release();
  await world.engine.idle(started.id);
});

test("after a restart what was due is planned until the guard looks again", async () => {
  ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "idea" }));
  guard(shop(), [CheckKind.CI, CheckKind.NAMES]);
  scheduler.tick();
  await turn();
  expect(items().map(({ state }) => state)).toEqual(["working", "queued"]);
  scheduler.stop();

  newScheduler();
  expect(items().map(({ state }) => state)).toEqual(["planned", "planned"]);
  scheduler.tick();
  await turn();
  expect(items().map(({ state }) => state)).toEqual(["working", "queued"]);
  await endCheck();
  await endCheck();
});

test("plans the five earliest checks", async () => {
  ok(world.tasks.update(world.task.id, { ...inputOf(world.task), state: "idea" }));
  const other = addProject("other");
  const intervals = { ci: 60, dependabot: 50, gate: 40, names: 30, security: 20 };
  for (const [kind, intervalMinutes] of Object.entries(intervals)) {
    ok(scheduler.configure(shop(), kind as CheckKind, { enabled: true, intervalMinutes }));
  }
  ok(scheduler.configure(other, CheckKind.CI, { enabled: true, intervalMinutes: 15 }));
  scheduler.tick();
  for (let left = 6; left > 0; left -= 1) {
    await turn();
    await endCheck();
  }

  expect(items().map(({ checkKind, projectId, state }) => [state, projectId === other, checkKind])).toEqual([
    ["planned", true, "ci"],
    ["planned", false, "security"],
    ["planned", false, "names"],
    ["planned", false, "gate"],
    ["planned", false, "dependabot"]
  ]);
});

test("leaves out what has ended, what waits for a decision, and a check of a removed project", async () => {
  switchOn();
  await world.foreman.look();
  const [started] = ok(world.engine.list());
  if (!started) throw new Error("setup failed");
  await world.engine.idle(started.id);
  expect(ok(world.engine.list())).toMatchObject([{ status: "waiting-decision" }]);
  const gone = addProject("gone");
  ok(scheduler.runNow(shop(), CheckKind.CI));
  ok(scheduler.runNow(gone, CheckKind.CI));
  await turn();
  ok(world.projects.remove(gone));

  expect(items()).toMatchObject([{ checkKind: "ci", projectId: shop() }]);
  world.storage.database.orm.update(runs).set({ status: RunStatus.MERGED }).where(eq(runs.id, started.id)).run();
  await endCheck();
  await scheduler.idle();
  expect(items()).toEqual([]);
});
