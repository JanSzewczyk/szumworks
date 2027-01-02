import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { ActivityOverview } from "@szumworks/shared/schemas/activity";
import { ActivityOverviewSchema } from "@szumworks/shared/schemas/activity";
import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { createActivity, weekStarts } from "#catalog/activity";
import { createCatalogRepository } from "#catalog/repository";
import { checkRuns, checks, gateRuns, tasks } from "#db/schema";
import { openStorage, type Storage } from "#system/storage";

/** Local time, so the weeks are the same in every time zone. */
const NOW = new Date(2027, 0, 2, 12);

let tmp: string;
let storage: Storage;

function git(cwd: string, args: Array<string>, date?: Date): void {
  const env = { ...process.env, GIT_COMMITTER_DATE: date?.toISOString() ?? "", GIT_CONFIG_GLOBAL: "/dev/null" };
  execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@example.com", ...args], { cwd, env, stdio: "ignore" });
}

function repository(name: string, commits: Array<[Date, string]>): string {
  const root = path.join(tmp, name);
  execFileSync("git", ["init", "-q", "-b", "main", root]);
  for (const [date, subject] of commits) git(root, ["commit", "--allow-empty", "-q", "-m", subject], date);
  return root;
}

function add(folder: string, values: Partial<ProjectInput> = {}): Project {
  const [error, project] = createCatalogRepository(storage.database).create(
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
          gateCommands: ["npm test"],
          implementer: null,
          name: "web",
          path: ".",
          profileId: "other",
          technology: ""
        }
      ],
      name: path.basename(folder),
      path: folder,
      prepareCommand: "",
      startCommand: "",
      startUrl: "",
      ...values
    },
    null
  );
  if (error) throw error;
  return project;
}

async function read(): Promise<ActivityOverview> {
  const repositoryOfProjects = createCatalogRepository(storage.database);
  const activity = createActivity({ database: storage.database, now: () => NOW, repository: repositoryOfProjects });
  const [error, overview] = await activity.read();
  if (error) throw error;
  return ActivityOverviewSchema.parse(overview);
}

beforeEach(async () => {
  tmp = realpathSync.native(mkdtempSync(path.join(tmpdir(), "szumworks-activity-")));
  const [error, opened] = await openStorage(path.join(tmp, "data"));
  if (error) throw error;
  storage = opened;
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

describe("weekStarts", () => {
  test("gives 13 Mondays at midnight, the last one of this week", () => {
    const weeks = weekStarts(NOW);

    expect(weeks).toHaveLength(13);
    expect(weeks.every((week) => week.getDay() === 1 && week.getHours() === 0)).toBe(true);
    expect(weeks[0]).toEqual(new Date(2026, 9, 5));
    expect(weeks[12]).toEqual(new Date(2026, 11, 28));
  });

  test("keeps a Monday and a Sunday in their own week", () => {
    expect(weekStarts(new Date(2026, 11, 28))[12]).toEqual(new Date(2026, 11, 28));
    expect(weekStarts(new Date(2027, 0, 3, 23, 59))[12]).toEqual(new Date(2026, 11, 28));
  });
});

describe("activity", () => {
  test("counts commits of the main branch by week and lists the newest", async () => {
    add(
      repository("store", [
        [new Date(2026, 7, 1), "too old"],
        [new Date(2026, 9, 5, 0, 1), "first week"],
        [new Date(2026, 11, 28, 9), "this week"],
        [new Date(2027, 0, 1, 9), "newest"]
      ])
    );

    const { projects } = await read();

    expect(projects[0]?.commits).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(projects[0]?.events.map((event) => (event.kind === "commit" ? event.subject : ""))).toEqual([
      "newest",
      "this week",
      "first week",
      "too old"
    ]);
  });

  test("has no commits for a missing folder or branch, and still lists the project", async () => {
    const gone = add(repository("gone", [[new Date(2026, 11, 28), "a"]]));
    rmSync(gone.path, { force: true, recursive: true });
    add(repository("other", [[new Date(2026, 11, 28), "a"]]), { mainBranch: "absent" });

    const { projects } = await read();

    expect(projects.map((project) => project.commits)).toEqual([null, null]);
  });

  test("counts a check once a day and tells only what went wrong", async () => {
    const { id: projectId } = add(repository("store", []));
    const at = new Date(2026, 11, 29, 10);
    const later = new Date(2026, 11, 29, 11);
    const { orm } = storage.database;
    orm
      .insert(checkRuns)
      .values([
        { at, kind: "security", outcome: "problem", projectId },
        { at: later, kind: "security", outcome: "problem", projectId },
        { at: later, kind: "names", outcome: "ok", projectId },
        { at: later, kind: "gate", outcome: "problem", projectId },
        { at: new Date(2026, 7, 1), kind: "names", outcome: "problem", projectId }
      ])
      .run();
    orm
      .insert(checks)
      .values({
        enabled: true,
        intervalMinutes: 60,
        kind: "security",
        lastRunAt: later,
        message: "2 alerts",
        projectId
      })
      .run();

    const { projects } = await read();

    expect(projects[0]?.checks.at(-1)).toBe(3);
    expect(projects[0]?.events).toEqual([
      {
        at: later.toISOString(),
        checkKind: "security",
        kind: "check",
        message: "2 alerts",
        outcome: "problem"
      }
    ]);
  });

  test("gives a running gate apart from the events", async () => {
    const { id: projectId } = add(repository("store", []));
    const startedAt = new Date(2027, 0, 2, 11);
    const run = { commit: "abc", projectId, ref: "main" };
    storage.database.orm
      .insert(gateRuns)
      .values([
        {
          ...run,
          finishedAt: new Date(2027, 0, 1, 10, 1),
          id: "done",
          startedAt: new Date(2027, 0, 1, 10),
          status: "failed",
          steps: [
            { command: "npm test", cwd: ".", durationMs: 1, exitCode: 1, module: null, output: "", status: "failed" }
          ]
        },
        { ...run, finishedAt: null, id: "now", startedAt, status: "running", steps: [] }
      ])
      .run();

    const { projects } = await read();

    expect(projects[0]?.gateStartedAt).toBe(startedAt.toISOString());
    expect(projects[0]?.events).toEqual([
      { at: new Date(2027, 0, 1, 10, 1).toISOString(), failedCommand: "npm test", kind: "gate", status: "failed" }
    ]);
  });

  test("counts tasks created and keeps the five newest events", async () => {
    const { id: projectId } = add(repository("store", []));
    storage.database.orm
      .insert(tasks)
      .values(
        [1, 2, 3, 4, 5, 6].map((hour) => ({
          createdAt: new Date(2026, 11, 29, hour),
          criteria: [],
          description: "",
          id: `task-${hour}`,
          line: "features" as const,
          localOnly: true,
          modulePaths: [],
          priority: "medium" as const,
          projectId,
          state: "idea" as const,
          title: `Task ${hour}`,
          updatedAt: new Date(2026, 11, 29, hour)
        }))
      )
      .run();

    const { projects } = await read();

    expect(projects[0]?.tasks.at(-1)).toBe(6);
    expect(projects[0]?.events.map((event) => (event.kind === "task" ? event.taskId : ""))).toEqual([
      "task-6",
      "task-5",
      "task-4",
      "task-3",
      "task-2"
    ]);
  });
});
