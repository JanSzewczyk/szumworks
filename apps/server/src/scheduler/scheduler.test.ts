import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { Project } from "@szumworks/shared/schemas/project";
import { CheckKind } from "@szumworks/shared/types/check";
import { TaskState } from "@szumworks/shared/types/task";
import { inputOf } from "@szumworks/shared/utils/task";
import { asc } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";

import { createTaskRepository, type TaskRepository } from "#board/repository";
import { type CatalogRepository, createCatalogRepository } from "#catalog/repository";
import { checkRuns } from "#db/schema";
import { createRoutineRepository } from "#foreman/repository";
import type { Probe } from "#scheduler/probes";
import { createScheduler, type Scheduler } from "#scheduler/scheduler";
import { openStorage, type Storage } from "#system/storage";
import { createWorkOrder, type WorkOrder } from "#work/order";

let tmp: string;
let storage: Storage;
let repository: CatalogRepository;
let tasks: TaskRepository;
let order: WorkOrder;
let project: Project;
let clock: Date;
let probe: Probe;
let runs: Array<CheckKind>;
let fingerprint: string;

const PROBLEM: Probe = {
  finding: { criteria: ["zielone"], description: "pierwszy", priority: "high", title: "Czerwone CI" },
  outcome: "problem"
};

function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

function makeScheduler(): Scheduler {
  return createScheduler({
    catalogFingerprint: () => fingerprint,
    database: storage.database,
    now: () => clock,
    order,
    probes: async (_project, kind) => {
      runs.push(kind);
      return probe;
    },
    repository,
    tasks
  });
}

/** A scheduler whose checks last until the test ends them, in the order they began. */
function makeHeldScheduler() {
  const begun: Array<{ name: string; end(probe?: Probe): void }> = [];
  const scheduler = createScheduler({
    catalogFingerprint: () => fingerprint,
    database: storage.database,
    now: () => clock,
    order,
    probes: ({ name }, kind) => {
      const { promise, resolve } = Promise.withResolvers<Probe>();
      begun.push({ end: (result = { outcome: "ok" }) => resolve(result), name: `${name}:${kind}` });
      return promise;
    },
    repository,
    tasks
  });
  return { begun, names: () => begun.map(({ name }) => name), scheduler };
}

/** Lets the queue take its next step. */
async function turn(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
}

function addProject(name: string): Project {
  const folder = path.join(tmp, name);
  mkdirSync(path.join(folder, ".git"), { recursive: true });
  return ok(repository.create({ ...project, name, path: folder }, null));
}

function later(minutes: number): void {
  clock = new Date(clock.getTime() + minutes * 60_000);
}

async function run(scheduler: Scheduler, kind: CheckKind = CheckKind.CI): Promise<void> {
  ok(scheduler.runNow(project.id, kind));
  await scheduler.idle();
}

function history() {
  return storage.database.orm.select().from(checkRuns).orderBy(asc(checkRuns.id)).all();
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-scheduler-"));
  storage = ok(await openStorage(path.join(tmp, "home")));
  repository = createCatalogRepository(storage.database);
  tasks = createTaskRepository(storage.database);
  order = createWorkOrder(storage.database, { routines: createRoutineRepository(storage.database, { tasks }), tasks });
  const folder = path.join(tmp, "repo");
  mkdirSync(path.join(folder, ".git"), { recursive: true });
  project = ok(
    repository.create(
      {
        description: "",
        enabled: true,
        env: {},
        gateCommands: [],
        lines: DEFAULT_LINES,
        mainBranch: "main",
        modules: [
          {
            agents: {},
            dependsOn: [],
            gateCommands: [],
            name: "app",
            path: ".",
            technology: "TypeScript"
          }
        ],
        name: "repo",
        path: folder,
        prepareCommand: "",
        startCommand: "",
        startUrl: ""
      },
      null
    )
  );
  clock = new Date("2027-01-01T08:00:00Z");
  probe = PROBLEM;
  runs = [];
  fingerprint = "a";
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

test("keeps one task while the problem lasts", async () => {
  const scheduler = makeScheduler();

  await run(scheduler);
  await run(scheduler);

  expect(ok(tasks.list())).toMatchObject([{ checkKind: "ci", state: "idea", title: "Czerwone CI" }]);
});

test("neither closes nor duplicates the task when it cannot check", async () => {
  const scheduler = makeScheduler();
  await run(scheduler);

  probe = { outcome: "unknown", reason: "brak sieci" };
  await run(scheduler);
  probe = PROBLEM;
  await run(scheduler);

  expect(ok(tasks.list())).toMatchObject([{ state: "idea" }]);
});

test("closes the task when the problem is gone, and opens a new one when it returns", async () => {
  const scheduler = makeScheduler();
  await run(scheduler);

  probe = { outcome: "ok" };
  await run(scheduler);
  expect(ok(tasks.list())).toMatchObject([{ state: "done" }]);

  probe = PROBLEM;
  await run(scheduler);
  expect(ok(tasks.list()).map((task) => task.state)).toEqual(["done", "idea"]);
});

test("does not open a second task after you move a closed one back", async () => {
  const scheduler = makeScheduler();
  await run(scheduler);
  probe = { outcome: "ok" };
  await run(scheduler);
  const [task] = ok(tasks.list());
  if (!task) throw new Error("setup failed");
  ok(tasks.update(task.id, { ...inputOf(task), state: TaskState.IDEA }));

  probe = PROBLEM;
  await run(scheduler);

  expect(ok(tasks.list())).toHaveLength(1);
});

test("keeps a task of the guard in its project", async () => {
  const scheduler = makeScheduler();
  await run(scheduler);
  const [task] = ok(tasks.list());
  const other = addProject("other");
  if (!task) throw new Error("setup failed");

  const [error] = tasks.update(task.id, { ...inputOf(task), projectId: other.id });

  expect(error?.code).toBe("validation");
});

test("leaves the text of a task you have taken on", async () => {
  const scheduler = makeScheduler();
  await run(scheduler);
  const [task] = ok(tasks.list());
  if (!task) throw new Error("setup failed");
  ok(tasks.update(task.id, { ...inputOf(task), description: "moje notatki", state: TaskState.DOING }));

  await run(scheduler);

  expect(ok(tasks.list())).toMatchObject([{ description: "moje notatki", state: "doing" }]);
});

test("keeps a security task local even when asked otherwise", async () => {
  const scheduler = makeScheduler();
  await run(scheduler, CheckKind.SECURITY);
  const [task] = ok(tasks.list());
  if (!task) throw new Error("setup failed");

  const updated = ok(tasks.update(task.id, { ...inputOf(task), localOnly: false }));

  expect([task.localOnly, updated.localOnly]).toEqual([true, true]);
});

test("runs an overdue check once after a restart, however long the app was closed", async () => {
  ok(makeScheduler().guard(project.id, true));
  const first = makeScheduler();
  first.tick();
  await first.idle();
  runs = [];

  later(30 * 24 * 60);
  const second = makeScheduler();
  second.tick();
  second.tick();
  await second.idle();

  expect(runs.toSorted((a, b) => a.localeCompare(b))).toEqual(["ci", "dependabot", "gate", "names", "security"]);
});

test("waits for the interval, and retries sooner after it could not check", async () => {
  const scheduler = makeScheduler();
  ok(scheduler.configure(project.id, CheckKind.DEPENDABOT, { enabled: true, intervalMinutes: 1440 }));
  probe = { outcome: "unknown", reason: "brak sieci" };
  scheduler.tick();
  await scheduler.idle();

  later(59);
  scheduler.tick();
  await scheduler.idle();
  expect(runs).toHaveLength(1);

  later(1);
  probe = { outcome: "ok" };
  scheduler.tick();
  await scheduler.idle();
  later(1439);
  scheduler.tick();
  await scheduler.idle();

  expect(runs).toHaveLength(2);
});

test("runs the name check as soon as the catalog changes", async () => {
  const scheduler = makeScheduler();
  ok(scheduler.configure(project.id, CheckKind.NAMES, { enabled: true, intervalMinutes: 1440 }));
  scheduler.tick();
  await scheduler.idle();

  later(1);
  scheduler.tick();
  fingerprint = "b";
  scheduler.tick();
  await scheduler.idle();

  expect(runs).toHaveLength(2);
});

test("starts nothing for a switched off check, and nothing after stop", async () => {
  const scheduler = makeScheduler();
  scheduler.tick();
  ok(scheduler.guard(project.id, true));
  scheduler.stop();
  scheduler.tick();
  await scheduler.idle();

  expect(runs).toEqual([]);
});

test("says since when a check runs, and nothing while it waits in the queue", async () => {
  const finish = Promise.withResolvers<Probe>();
  const started = Promise.withResolvers<void>();
  const scheduler = createScheduler({
    catalogFingerprint: () => fingerprint,
    database: storage.database,
    now: () => clock,
    order,
    probes: () => {
      started.resolve();
      return finish.promise;
    },
    repository,
    tasks
  });
  function shown(kind: CheckKind) {
    return ok(scheduler.list()).find((check) => check.kind === kind);
  }

  ok(scheduler.runNow(project.id, CheckKind.CI));
  ok(scheduler.runNow(project.id, CheckKind.SECURITY));
  await started.promise;

  expect(shown(CheckKind.CI)).toMatchObject({ running: true, runningSince: clock.toISOString() });
  expect(shown(CheckKind.SECURITY)).toMatchObject({ running: true, runningSince: null });

  finish.resolve({ outcome: "ok" });
  await scheduler.idle();
  expect(shown(CheckKind.CI)).toMatchObject({ running: false, runningSince: null });
});

test("records every run with its outcome and time", async () => {
  const scheduler = makeScheduler();
  const start = clock;

  await run(scheduler);
  probe = { outcome: "ok" };
  await run(scheduler);
  later(5);
  probe = { outcome: "unknown", reason: "brak sieci" };
  await run(scheduler, CheckKind.SECURITY);

  expect(history()).toMatchObject([
    { at: start, kind: "ci", outcome: "problem", projectId: project.id },
    { at: start, kind: "ci", outcome: "ok", projectId: project.id },
    { at: clock, kind: "security", outcome: "unknown", projectId: project.id }
  ]);
});

test("keeps 13 weeks of runs, of every check", async () => {
  const scheduler = makeScheduler();
  await run(scheduler, CheckKind.SECURITY);
  later(1);
  await run(scheduler, CheckKind.DEPENDABOT);

  later(13 * 7 * 24 * 60);
  await run(scheduler);

  expect(history().map((row) => row.kind)).toEqual(["dependabot", "ci"]);
});

test("forgets the runs of a removed project only", async () => {
  const scheduler = makeScheduler();
  const other = addProject("other");
  await run(scheduler);
  ok(scheduler.runNow(other.id, CheckKind.CI));
  await scheduler.idle();

  ok(repository.remove(project.id));

  expect(history().map((row) => row.projectId)).toEqual([other.id]);
});

test("runs one quick check and one gate at once, each line in the order it was filled", async () => {
  const { begun, names, scheduler } = makeHeldScheduler();
  const second = addProject("second");
  for (const [id, kind] of [
    [second.id, CheckKind.SECURITY],
    [project.id, CheckKind.GATE],
    [project.id, CheckKind.CI],
    [second.id, CheckKind.GATE],
    [second.id, CheckKind.CI]
  ] as const) {
    ok(scheduler.runNow(id, kind));
  }

  await turn();
  expect(names()).toEqual(["second:security", "repo:gate"]);

  begun[0]?.end();
  await turn();
  expect(names().slice(2)).toEqual(["repo:ci"]);

  begun[2]?.end();
  await turn();
  expect(names().slice(3)).toEqual(["second:ci"]);

  begun[1]?.end();
  await turn();
  expect(names().slice(4)).toEqual(["second:gate"]);

  begun[3]?.end();
  begun[4]?.end();
  await scheduler.idle();
  expect(names()).toHaveLength(5);
});

test("does not add a check that waits or runs, and takes it again once it has finished", async () => {
  const { begun, names, scheduler } = makeHeldScheduler();
  ok(scheduler.configure(project.id, CheckKind.CI, { enabled: true, intervalMinutes: 60 }));
  ok(scheduler.runNow(project.id, CheckKind.CI));
  ok(scheduler.runNow(project.id, CheckKind.SECURITY));
  ok(scheduler.runNow(project.id, CheckKind.SECURITY));
  await turn();
  scheduler.tick();
  ok(scheduler.runNow(project.id, CheckKind.CI));

  begun[0]?.end();
  await turn();
  begun[1]?.end();
  await scheduler.idle();
  expect(names()).toEqual(["repo:ci", "repo:security"]);

  ok(scheduler.runNow(project.id, CheckKind.CI));
  await turn();
  expect(names()).toHaveLength(3);
  begun[2]?.end();
  await scheduler.idle();
});

test("goes on with the next check when one breaks", async () => {
  const broken = createScheduler({
    catalogFingerprint: () => {
      throw new Error("no catalog");
    },
    database: storage.database,
    order,
    probes: async (_project, kind) => {
      runs.push(kind);
      return { outcome: "ok" };
    },
    repository,
    tasks
  });

  ok(broken.runNow(project.id, CheckKind.NAMES));
  ok(broken.runNow(project.id, CheckKind.CI));
  await broken.idle();

  expect(runs).toEqual(["ci"]);
  expect(ok(broken.list()).some((check) => check.running)).toBe(false);
});

test("skips a check whose project was removed while it waited", async () => {
  const { begun, names, scheduler } = makeHeldScheduler();
  const gone = addProject("gone");
  ok(scheduler.runNow(project.id, CheckKind.CI));
  ok(scheduler.runNow(gone.id, CheckKind.CI));
  ok(scheduler.runNow(project.id, CheckKind.SECURITY));
  await turn();
  ok(repository.remove(gone.id));

  begun[0]?.end();
  await turn();
  begun[1]?.end();
  await scheduler.idle();

  expect(names()).toEqual(["repo:ci", "repo:security"]);
});

test("a stop leaves nothing hanging, and what it cut short is due at the next start", async () => {
  const { begun, names, scheduler } = makeHeldScheduler();
  ok(scheduler.guard(project.id, true));
  scheduler.tick();
  await turn();
  expect(names()).toEqual(["repo:dependabot", "repo:gate"]);

  scheduler.stop();
  const idle = scheduler.idle();
  for (const { end } of begun) end();
  await idle;
  await turn();
  expect(names()).toHaveLength(2);
  expect(history()).toEqual([]);

  const next = makeScheduler();
  next.tick();
  await next.idle();
  expect(runs).toHaveLength(5);
});
