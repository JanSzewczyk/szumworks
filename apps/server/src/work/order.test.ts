import { DEFAULT_FACTORY_LIMITS } from "@szumworks/shared/constants/factory";
import { WorkListSchema } from "@szumworks/shared/schemas/work";
import { CheckKind } from "@szumworks/shared/types/check";
import { inputOf } from "@szumworks/shared/utils/task";
import { beforeEach, expect, test } from "vitest";

import { addProject, addTask, newEngine, ok, openProject, run, startWorld, world, writes } from "#engine/test-world";
import type { Probe } from "#scheduler/probes";
import { createScheduler, type Scheduler } from "#scheduler/scheduler";
import { createSettingsStore } from "#system/settings-store";
import { checkKey, routineKey, taskKey } from "#work/order";
import { workRoutes } from "#work/routes";
import { createWork } from "#work/work";

startWorld();

const DAY = 24 * 60 * 60_000;
const SERVED = { discovery: false, features: true, maintenance: true };

let scheduler: Scheduler;
/** The checks that began, in the order they did. */
let begun: Array<string>;
let ends: Array<(probe: Probe) => void>;

/** As after a start of the server: with nothing in the queue of the guard. */
function newScheduler(): void {
  begun = [];
  ends = [];
  scheduler = createScheduler({
    catalogFingerprint: () => "a",
    database: world.storage.database,
    now: () => new Date(world.time),
    order: world.order,
    probes: ({ id }, kind) => {
      const { promise, resolve } = Promise.withResolvers<Probe>();
      begun.push(checkKey(id, kind));
      ends.push(resolve);
      return promise;
    },
    repository: world.projects,
    tasks: world.tasks
  });
}

async function turn(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
}

/** Lets every check end, one after the other. */
async function endChecks(): Promise<void> {
  await turn();
  while (ends.length > 0) {
    ends.shift()?.({ outcome: "ok" });
    await turn();
  }
}

function service() {
  const { engine, foreman, order, projects, routines, tasks } = world;
  return createWork({ engine, foreman, order, projects, routines, scheduler, tasks });
}

function reorder(...keys: Array<string>): void {
  ok(service().reorder(keys));
}

/** What waits, from the top, with a star at what the user has fixed. */
function queue(): Array<string> {
  return ok(service().list())
    .filter(({ state }) => state === "queued")
    .map(({ isPinned, key }) => (isPinned ? `*${key}` : key));
}

/** What the foreman starts in one look, in the order it did. */
async function look(onStart: () => void = () => {}): Promise<Array<string>> {
  const known = new Set(ok(world.engine.list()).map(({ id }) => id));
  const started: Array<string> = [];
  const unsubscribe = world.engine.subscribe(({ runId }) => {
    if (known.has(runId)) return;
    known.add(runId);
    started.push(runId);
    onStart();
  });
  await world.foreman.look();
  unsubscribe();
  const titles = started.map((id) => ok(world.engine.details(id)).run.task.title);
  for (const { id } of ok(world.engine.list())) await world.engine.idle(id);
  return titles;
}

function shop(): string {
  return world.task.projectId;
}

function plan(enabled = true): void {
  ok(world.foreman.configure(shop(), "repository", { enabled, intervalDays: 7, memberId: null }));
}

function check(projectId: string, ...kinds: Array<CheckKind>): void {
  for (const kind of kinds) ok(scheduler.runNow(projectId, kind));
}

/** Limits that hold nothing back, so that only the order decides. */
function openFactory(): void {
  openProject();
  ok(
    world.foreman.saveLimits({
      ...DEFAULT_FACTORY_LIMITS,
      maxReviewsPerProject: 20,
      maxRuns: 20,
      maxRunsPerProject: 20
    })
  );
}

beforeEach(newScheduler);

test("both agents follow one mixed order, and new work joins below it", async () => {
  openFactory();
  world.gh["repos/acme/shop"] = { default_branch: "main", private: false };
  const first = taskKey(world.task.id);
  const low = taskKey(addTask("Low", { priority: "low" }).id);
  const routine = routineKey(shop(), "repository");
  const [names, security, gate] = [CheckKind.NAMES, CheckKind.SECURITY, CheckKind.GATE].map((kind) =>
    checkKey(shop(), kind)
  );
  if (!(names && security && gate)) throw new Error("setup failed");
  plan();
  check(shop(), CheckKind.CI, CheckKind.NAMES, CheckKind.SECURITY);
  await turn();
  expect(queue()).toEqual([names, security, routine, first, low]);

  reorder(low, security, routine);
  const urgent = taskKey(addTask("Urgent", { priority: "high" }).id);
  check(shop(), CheckKind.DEPENDABOT);
  expect(queue()).toEqual([
    `*${low}`,
    `*${security}`,
    `*${routine}`,
    names,
    checkKey(shop(), CheckKind.DEPENDABOT),
    urgent,
    first
  ]);
  expect(ok(world.foreman.state()).waiting.map(({ title }) => title)).toEqual(["Low", "Urgent", "Polite greeting"]);

  ok(world.foreman.switchTo(true));
  expect(await look()).toEqual(["Low", "Ustawienia repozytorium", "Urgent", "Polite greeting"]);
  expect(queue()[0]).toBe(`*${security}`);

  await endChecks();
  expect(begun).toEqual([checkKey(shop(), CheckKind.CI), security, names, checkKey(shop(), CheckKind.DEPENDABOT)]);
  expect(world.order.keys()).toEqual([]);
});

test("a fixed gate does not hold up the quick checks below it, nor a check the foreman", async () => {
  openFactory();
  const other = addProject("other");
  check(shop(), CheckKind.GATE, CheckKind.CI);
  await turn();
  check(other, CheckKind.SECURITY, CheckKind.NAMES, CheckKind.GATE);
  reorder(checkKey(other, CheckKind.GATE), checkKey(other, CheckKind.NAMES), taskKey(world.task.id));

  ok(world.foreman.switchTo(true));
  expect(await look()).toEqual(["Polite greeting"]);
  /** The second to begin was the quick one. */
  ends.splice(1, 1)[0]?.({ outcome: "ok" });
  await turn();
  expect(begun.slice(2)).toEqual([checkKey(other, CheckKind.NAMES)]);
  await endChecks();
  expect(begun).toHaveLength(5);
});

test("work that cannot start keeps its place and lets the work below it go", async () => {
  openFactory();
  const other = addProject("other");
  const stuck = taskKey(addTask("Stuck", { projectId: other }).id);
  const late = taskKey(addTask("Late", { priority: "low" }).id);
  reorder(stuck, late);
  ok(world.foreman.serve(other, { enabled: false, lines: SERVED }));
  ok(world.foreman.switchTo(true));

  expect(await look()).toEqual(["Late", "Polite greeting"]);
  expect(ok(service().list())).toMatchObject([{ isPinned: true, key: stuck, state: "on-hold" }]);

  const held = taskKey(addTask("Held", { projectId: other }).id);
  reorder(held, stuck);
  expect(world.order.keys()).toEqual([stuck]);

  ok(world.foreman.serve(other, { enabled: true, lines: SERVED }));
  expect(await look()).toEqual(["Stuck", "Held"]);
});

test("the limits hold whatever the order", async () => {
  openProject();
  const second = addTask("Second", { priority: "low" });
  addTask("Elsewhere", { projectId: addProject("other") });
  reorder(taskKey(second.id), taskKey(world.task.id));
  ok(world.foreman.switchTo(true));

  expect(await look()).toEqual(["Second", "Elsewhere"]);
  expect(world.order.keys()).toEqual([taskKey(world.task.id)]);
});

test("an order changed in the middle of a look counts from the next start", async () => {
  openFactory();
  const [second, third] = ["Second", "Third"].map((title) => taskKey(addTask(title).id));
  if (!(second && third)) throw new Error("setup failed");
  reorder(second);
  ok(world.foreman.switchTo(true));
  let starts = 0;

  expect(
    await look(() => {
      starts += 1;
      if (starts === 1) reorder(third);
    })
  ).toEqual(["Second", "Third", "Polite greeting"]);
});

test("the last of two quick changes counts, and an empty list restores the automatic order", () => {
  const first = taskKey(world.task.id);
  const second = taskKey(addTask("Second", { priority: "low" }).id);
  const third = taskKey(addTask("Third", { priority: "low" }).id);

  reorder(third, second);
  reorder(second, third);
  expect(queue()).toEqual([`*${second}`, `*${third}`, first]);

  reorder();
  expect(queue()).toEqual([first, second, third]);
});

test("leaves out keys that cannot be fixed and counts a repeated one once", async () => {
  openFactory();
  const id = await run();
  const ready = taskKey(addTask("Ready").id);
  const other = addProject("other");
  const held = taskKey(addTask("Held", { projectId: other }).id);
  ok(world.projects.serve(other, { enabled: false, lines: SERVED }));
  ok(world.foreman.switchTo(true));
  ok(scheduler.configure(shop(), CheckKind.NAMES, { enabled: true, intervalMinutes: 60 }));
  check(shop(), CheckKind.CI, CheckKind.SECURITY);
  await turn();

  const answer = await workRoutes({ work: service() }).request("/api/work/order", {
    body: JSON.stringify({
      keys: [
        `run:${id}`,
        checkKey(shop(), CheckKind.CI),
        checkKey(shop(), CheckKind.NAMES),
        held,
        "task:unknown",
        "nonsense",
        checkKey(shop(), CheckKind.SECURITY),
        ready,
        checkKey(shop(), CheckKind.SECURITY)
      ]
    }),
    method: "PUT"
  });

  expect(answer.status).toBe(200);
  expect(world.order.keys()).toEqual([checkKey(shop(), CheckKind.SECURITY), ready]);
  const list = WorkListSchema.parse(await answer.json());
  expect(list.filter(({ isPinned }) => isPinned).map(({ key }) => key)).toEqual(world.order.keys());
  await endChecks();
});

test.each([[["a"]], [{ keys: [1] }], [{}], [{ keys: [], more: 1 }]])("refuses the body %j", async (body) => {
  reorder(taskKey(world.task.id));
  const init = { body: JSON.stringify(body), method: "PUT" };

  expect((await workRoutes({ work: service() }).request("/api/work/order", init)).status).toBe(422);
  expect(world.order.keys()).toEqual([taskKey(world.task.id)]);
});

test("a check fixed once goes back to the automatic order when it repeats", async () => {
  check(shop(), CheckKind.CI, CheckKind.NAMES, CheckKind.SECURITY);
  await turn();
  reorder(checkKey(shop(), CheckKind.SECURITY));
  await endChecks();

  check(shop(), CheckKind.CI, CheckKind.NAMES, CheckKind.SECURITY);
  await endChecks();

  const [ci, names, security] = [CheckKind.CI, CheckKind.NAMES, CheckKind.SECURITY].map((kind) =>
    checkKey(shop(), kind)
  );
  expect(begun).toEqual([ci, security, names, ci, names, security]);
});

test("after a restart the order is the same, without a check that no longer waits", async () => {
  openFactory();
  const second = addTask("Second", { priority: "low" });
  for (const kind of [CheckKind.DEPENDABOT, CheckKind.NAMES, CheckKind.CI]) {
    ok(scheduler.configure(shop(), kind, { enabled: true, intervalMinutes: 60 }));
  }
  scheduler.tick();
  check(shop(), CheckKind.SECURITY);
  await turn();
  const [working] = begun;
  const due = [CheckKind.DEPENDABOT, CheckKind.NAMES, CheckKind.CI]
    .map((kind) => checkKey(shop(), kind))
    .filter((key) => key !== working);
  const last = due.at(-1) ?? "";
  reorder(checkKey(shop(), CheckKind.SECURITY), last, taskKey(second.id));
  scheduler.stop();
  scheduler.tick();
  await world.engine.close();

  world.engine = newEngine();
  newScheduler();
  const planned = ok(service().list()).filter(({ state }) => state === "planned");
  expect(planned).toHaveLength(3);
  expect(planned.some(({ isPinned }) => isPinned)).toBe(false);
  expect(world.order.keys()).toEqual([checkKey(shop(), CheckKind.SECURITY), last, taskKey(second.id)]);

  scheduler.tick();
  expect(world.order.keys()).toEqual([last, taskKey(second.id)]);
  await turn();
  expect(begun).toEqual([last]);
  ok(world.foreman.switchTo(true));
  expect(await look()).toEqual(["Second", "Polite greeting"]);
  await endChecks();
});

test("a task that leaves Ready loses its place for good, whoever moves it", async () => {
  openFactory();
  const second = addTask("Second", { priority: "low" });
  const third = addTask("Third", { priority: "low" });
  const all = [third, second, world.task].map(({ id }) => taskKey(id));
  reorder(...all);

  ok(world.tasks.update(third.id, { ...inputOf(third), state: "idea" }));
  ok(world.tasks.update(third.id, { ...inputOf(third), state: "ready" }));
  expect(world.order.keys()).toEqual(all.slice(1));

  /** Started with the user's button, with the factory off. */
  await run();
  expect(world.order.keys()).toEqual([taskKey(second.id)]);

  ok(world.tasks.remove(second.id));
  expect(world.order.keys()).toEqual([]);
});

test("recurring work loses its place when it starts by hand or is switched off", async () => {
  openFactory();
  world.gh["repos/acme/shop"] = { default_branch: "main", private: false };
  plan();
  const key = routineKey(shop(), "repository");
  reorder(taskKey(world.task.id), key);

  plan(false);
  plan();
  expect(queue()).toEqual([`*${taskKey(world.task.id)}`, key]);

  reorder(key, taskKey(world.task.id));
  const { id } = ok(await world.foreman.runNow(shop(), "repository"));
  await world.engine.idle(id);
  expect(world.order.keys()).toEqual([taskKey(world.task.id)]);
  world.time += 8 * DAY;
  expect(queue()).toEqual([`*${taskKey(world.task.id)}`, key]);
});

test("a run that waits for room again stays above the fixed work", async () => {
  openProject();
  const id = await run();
  const ready = taskKey(addTask("Ready").id);
  reorder(ready);
  world.script.developer = [writes("app/a.txt", "good evening\n")];
  ok(world.foreman.saveLimits({ ...DEFAULT_FACTORY_LIMITS, dailyBudgetUsd: 0.01 }));
  ok(await world.engine.decide(id, { kind: "send-back", openedAt: new Date(world.time).toISOString(), reason: "x" }));

  expect(queue()).toEqual([`run:${id}`, `*${ready}`]);
});

test("a record that cannot be read leaves the automatic order", async () => {
  createSettingsStore(world.storage.database).write("work-order", { keys: "broken" });
  const second = taskKey(addTask("Second", { priority: "high" }).id);
  check(shop(), CheckKind.CI);
  await turn();

  expect(begun).toEqual([checkKey(shop(), CheckKind.CI)]);
  expect(queue()).toEqual([second, taskKey(world.task.id)]);
  reorder(taskKey(world.task.id));
  expect(queue()).toEqual([`*${taskKey(world.task.id)}`, second]);
  await endChecks();
});
