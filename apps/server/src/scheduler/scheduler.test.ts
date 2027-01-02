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
import type { Probe } from "#scheduler/probes";
import { createScheduler, type Scheduler } from "#scheduler/scheduler";
import { openStorage, type Storage } from "#system/storage";

let tmp: string;
let storage: Storage;
let repository: CatalogRepository;
let tasks: TaskRepository;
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
    probes: async (_project, kind) => {
      runs.push(kind);
      return probe;
    },
    repository,
    tasks
  });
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
            implementer: null,
            name: "app",
            path: ".",
            profileId: "typescript",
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
  const other = ok(repository.create({ ...project, name: "other", path: path.join(tmp, "other") }, null));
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
  const other = ok(repository.create({ ...project, name: "other", path: path.join(tmp, "other") }, null));
  await run(scheduler);
  ok(scheduler.runNow(other.id, CheckKind.CI));
  await scheduler.idle();

  ok(repository.remove(project.id));

  expect(history().map((row) => row.projectId)).toEqual([other.id]);
});
