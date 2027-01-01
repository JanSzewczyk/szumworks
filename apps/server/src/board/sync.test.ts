import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  DEFAULT_LINES,
  type Project,
  type Result,
  ServiceError,
  ServiceErrorCode,
  type Task,
  type TaskInput
} from "@szumworks/shared";
import { afterEach, beforeEach, expect, test } from "vitest";

import { createCatalogRepository } from "../catalog/repository.ts";
import { openStorage, type Storage } from "../system/storage.ts";
import { bodyOf, parseBody } from "./card.ts";
import type { BoardClient, BoardFieldKey, RemoteItem } from "./client.ts";
import { createTaskRepository, type TaskRepository } from "./repository.ts";
import { type BoardSync, createBoardSync } from "./sync.ts";

let tmp: string;
let storage: Storage;
let tasks: TaskRepository;
let board: BoardSync;
let project: Project;
let input: TaskInput;
let github: ReturnType<typeof fakeBoard>;

function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

/** A board kept in memory, with the calls that wrote to it. */
function fakeBoard() {
  const items = new Map<string, RemoteItem>();
  const written: Array<string> = [];
  const state: { created: number; down: boolean; isPublic: boolean; next: number } = {
    created: 0,
    down: false,
    isPublic: false,
    next: 0
  };
  function id(prefix: string): string {
    state.next += 1;
    return `${prefix}${state.next}`;
  }
  function answer<T>(value: T): Promise<Result<T>> {
    if (state.down) {
      return Promise.resolve([new ServiceError(ServiceErrorCode.UNAVAILABLE, "GitHub nie odpowiada"), null]);
    }
    return Promise.resolve([null, value]);
  }
  function find(itemId: string): RemoteItem {
    const item = items.get(itemId);
    if (!item) throw new Error(`No item ${itemId}`);
    return item;
  }
  function add(title: string, body: string): RemoteItem {
    const fields = { line: null, modules: null, priority: null, project: null, state: null };
    const item: RemoteItem = {
      archived: false,
      content: { body, id: id("draft"), kind: "draft", title },
      fields,
      id: id("item")
    };
    items.set(item.id, item);
    return item;
  }
  const client: BoardClient = {
    convert(itemId) {
      const item = find(itemId);
      const content = { ...item.content, closed: false, id: id("issue"), kind: "issue" as const, url: "https://i/1" };
      items.set(itemId, { ...item, content });
      return answer({ contentId: content.id, url: content.url });
    },
    create() {
      state.created += 1;
      return answer({ id: "board", number: 1, url: "https://board" });
    },
    createDraft(_, title, body) {
      if (state.down) return answer({ contentId: "", itemId: "" });
      written.push(`${title}\n${body}`);
      const item = add(title, body);
      return answer({ contentId: item.content.id, itemId: item.id });
    },
    item: (itemId) => answer(items.get(itemId) ?? null),
    link: () => answer(true as const),
    prepare: (_, options) => {
      function field(names: Array<string>) {
        return { id: id("field"), options: Object.fromEntries(names.map((name) => [name, name])) };
      }
      return answer({
        line: field(options.line),
        modules: { id: "modules" },
        priority: field(options.priority),
        project: { id: "project" },
        state: field(options.state)
      });
    },
    read: () => answer({ isPublic: state.isPublic, items: [...items.values()].map((item) => structuredClone(item)) }),
    remove(_, itemId) {
      if (!state.down) items.delete(itemId);
      return answer(true as const);
    },
    repositoryId: () => answer("repository"),
    setField(_, itemId, __, key: BoardFieldKey, value) {
      if (state.down) return answer(true as const);
      written.push(value);
      find(itemId).fields[key] = value === "" ? null : value;
      return answer(true as const);
    },
    setText({ id: contentId }, title, body) {
      if (state.down) return answer(true as const);
      written.push(`${title}\n${body}`);
      const item = [...items.values()].find((found) => found.content.id === contentId);
      if (!item) throw new Error("No content");
      item.content.title = title;
      item.content.body = body;
      return answer(true as const);
    }
  };
  return { add, client, items, state, written };
}

function card(): RemoteItem {
  const [item, ...others] = github.items.values();
  if (!item || others.length > 0) throw new Error(`Expected one card, found ${github.items.size}`);
  return item;
}

function only(): Task {
  const [task, ...others] = ok(tasks.list());
  if (!task || others.length > 0) throw new Error("Expected one task");
  return task;
}

function history(): string {
  return ok(board.card(only().id))
    .history.map((entry) => entry.text)
    .join("\n");
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-board-"));
  storage = ok(await openStorage(path.join(tmp, "home")));
  const repository = createCatalogRepository(storage.database);
  project = ok(
    repository.create(
      {
        enabled: true,
        env: {},
        gateCommands: [],
        lines: DEFAULT_LINES,
        mainBranch: "main",
        modules: [
          {
            dependsOn: [],
            gateCommands: [],
            implementer: null,
            name: "web",
            path: "web",
            profileId: "typescript",
            technology: "TypeScript"
          }
        ],
        name: "app",
        path: path.join(tmp, "app"),
        prepareCommand: ""
      },
      "git@github.com:me/app.git"
    )
  );
  tasks = createTaskRepository(storage.database);
  github = fakeBoard();
  board = createBoardSync({ client: github.client, database: storage.database, repository, tasks });
  input = {
    criteria: ["działa"],
    description: "cel",
    line: "features",
    localOnly: false,
    modulePaths: ["web"],
    priority: "high",
    projectId: project.id,
    state: "idea",
    title: "Zadanie"
  };
  ok(await board.connect());
});

afterEach(() => {
  board.stop();
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

test("puts a task on the board with its column and fields, once", async () => {
  ok(tasks.create(input));

  await board.sync();
  await board.sync();

  expect(card()).toMatchObject({
    content: { title: "Zadanie" },
    fields: { line: "nowe funkcje", modules: "web", priority: "Wysoki", project: "app", state: "Pomysły" }
  });
  expect(parseBody(card().content.body)).toMatchObject({ criteria: "działa", description: "cel" });
});

test("never sends a local task or a security finding", async () => {
  ok(tasks.create({ ...input, localOnly: true, title: "SECRET-LOCAL" }));
  ok(tasks.createFromCheck({ ...input, description: "SECRET-ALERT", title: "SECRET-ALERT" }, "security"));

  await board.sync();

  expect(github.items.size).toBe(0);
  expect(github.written.join()).not.toContain("SECRET");
});

test("takes a column moved on the phone", async () => {
  ok(tasks.create(input));
  await board.sync();

  card().fields.state = "W toku";
  await board.sync();

  expect(only().state).toBe("doing");
  expect(history()).toContain("GitHub: stan „Pomysły” → „W toku”");
});

test("lets GitHub win when both sides changed, and keeps the app's value in the history", async () => {
  ok(tasks.create(input));
  await board.sync();
  const task = only();

  card().content.title = "Z telefonu";
  ok(tasks.update(task.id, { ...input, title: "Z aplikacji" }));
  await board.sync();

  expect(only().title).toBe("Z telefonu");
  expect(history()).toContain("W aplikacji było: „Z aplikacji”");
});

test("sends a change back when the app cannot accept it", async () => {
  ok(tasks.create({ ...input, criteria: [] }));
  await board.sync();

  card().fields.state = "Gotowe";
  await board.sync();

  expect([only().state, card().fields.state]).toEqual(["idea", "Pomysły"]);
});

test("keeps a change made while GitHub is away and sends it later", async () => {
  ok(tasks.create(input));
  await board.sync();

  github.state.down = true;
  ok(tasks.update(only().id, { ...input, state: "ready" }));
  expect((await board.sync()).error).toBe("GitHub nie odpowiada");

  github.state.down = false;
  expect((await board.sync()).error).toBe("");
  expect(card().fields.state).toBe("Gotowe");
});

test("removes the card of a removed task and of one made local", async () => {
  ok(tasks.create(input));
  ok(tasks.create({ ...input, title: "Drugie" }));
  await board.sync();
  const [first, second] = ok(tasks.list());
  if (!(first && second)) throw new Error("setup failed");

  ok(tasks.remove(first.id));
  ok(tasks.update(second.id, { ...input, localOnly: true, title: "Drugie" }));
  await board.sync();
  await board.sync();

  expect(github.items.size).toBe(0);
  expect(only()).toMatchObject({ localOnly: true, title: "Drugie" });
});

test("keeps a task whose card was removed on GitHub, as a local one", async () => {
  ok(tasks.create(input));
  await board.sync();

  github.items.clear();
  await board.sync();

  expect(only().localOnly).toBe(true);
  expect(github.items.size).toBe(0);
});

test("finds a card again by the task it names instead of making a second one", async () => {
  const task = ok(tasks.create(input));
  github.add("Zadanie", bodyOf("cel", "działa", task.id));

  await board.sync();

  expect(card().fields.state).toBe("Pomysły");
  expect(ok(tasks.list())).toHaveLength(1);
});

test("turns a card added on GitHub into a task when it names a project", async () => {
  const named = github.add("Z telefonu", "pomysł");
  named.fields.project = "app";
  github.add("Bez projektu", "");

  const status = await board.sync();

  expect(only()).toMatchObject({ description: "pomysł", projectId: project.id, state: "idea", title: "Z telefonu" });
  expect(status.unassigned).toBe(1);
});

test("sends nothing to a board that became public", async () => {
  ok(tasks.create(input));
  github.state.isPublic = true;

  const status = await board.sync();

  expect(status.error).toContain("publiczna");
  expect(github.written).toEqual([]);
});

test("turns a draft into an issue and reports its address", async () => {
  const task = ok(tasks.create(input));
  await board.sync();

  ok(await board.publish(task.id));
  await board.sync();

  expect(ok(board.card(task.id))).toMatchObject({ issueUrl: "https://i/1", kind: "issue", publish: null });
  expect(board.published(task.id)).toBe(true);
});

test("makes one board however often it is connected", async () => {
  ok(await board.connect());

  expect(github.state.created).toBe(1);
});
