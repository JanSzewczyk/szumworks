import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { TaskInput } from "@szumworks/shared/schemas/task";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTaskRepository, type TaskRepository } from "#board/repository";
import { createCatalogRepository } from "#catalog/repository";
import { modules } from "#db/schema";
import { openStorage, type Storage } from "#system/storage";

let tmp: string;
let storage: Storage;
let tasks: TaskRepository;
let input: TaskInput;

function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-tasks-"));
  storage = ok(await openStorage(path.join(tmp, "home")));
  tasks = createTaskRepository(storage.database);
  const project = ok(
    createCatalogRepository(storage.database).create(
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
        name: "app",
        path: path.join(tmp, "app"),
        prepareCommand: "",
        startCommand: "",
        startUrl: ""
      },
      null
    )
  );
  input = {
    criteria: [],
    description: "",
    kind: "task",
    line: "features",
    localOnly: false,
    memberId: null,
    modulePaths: [],
    priority: "medium",
    projectId: project.id,
    state: "idea",
    title: "Eksport"
  };
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

test.each(["ready", "doing", "review"] as const)("refuses a task in %s without criteria, new or moved", (state) => {
  const task = ok(tasks.create(input));

  const [createError] = tasks.create({ ...input, state });
  const [moveError] = tasks.update(task.id, { ...input, state });

  expect([createError?.code, moveError?.code]).toEqual(["validation", "validation"]);
});

test("refuses to remove the last criterion of a ready task", () => {
  const task = ok(tasks.create({ ...input, criteria: ["działa"], state: "ready" }));

  const [error] = tasks.update(task.id, { ...input, state: "ready" });

  expect(error?.code).toBe("validation");
});

test("refuses a task of a project that does not exist", () => {
  const [error] = tasks.create({ ...input, projectId: "none" });

  expect(error?.code).toBe("not-found");
});

test.each([
  ["unknown", ["apps/none"]],
  ["repeated", [".", "."]]
])("refuses %s modules, new or changed", (_name, modulePaths) => {
  const task = ok(tasks.create({ ...input, modulePaths: ["."] }));

  const [createError] = tasks.create({ ...input, modulePaths });
  const [updateError] = tasks.update(task.id, { ...input, modulePaths });

  expect([createError?.code, updateError?.code]).toEqual(["validation", "validation"]);
});

test("a task keeps a module the project has lost, so it can still be edited", () => {
  const task = ok(tasks.create({ ...input, modulePaths: ["."] }));
  storage.database.orm.update(modules).set({ path: "apps/web" }).run();

  const updated = ok(tasks.update(task.id, { ...input, modulePaths: ["."], title: "Nowy tytuł" }));

  expect(updated).toMatchObject({ modulePaths: ["."], title: "Nowy tytuł" });
});
