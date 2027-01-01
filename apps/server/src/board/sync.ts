import { getLogger } from "@logtape/logtape";
import { BOARD_LINES, BOARD_PRIORITIES, BOARD_STATES } from "@szumworks/shared/constants/board";
import { TASK_STATES } from "@szumworks/shared/constants/task";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { BoardStatus, TaskCard } from "@szumworks/shared/schemas/board";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import { CheckKind } from "@szumworks/shared/types/check";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";
import { inputOf } from "@szumworks/shared/utils/task";
import { missingCriteria } from "@szumworks/shared/utils/task-criteria";
import { asc, eq } from "drizzle-orm";
import i18next from "i18next";
import { z } from "zod";
import { bodyOf, type CardField, type CardSnapshot, type CardValues, merge, parseBody, valuesOf } from "#board/card";
import { type BoardClient, BoardFieldsSchema, type CardContent, type RemoteItem } from "#board/client";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { cards, settings, taskHistory } from "#db/schema";
import { repositorySlug } from "#scheduler/github";

const log = getLogger(["app", "board"]);

const SETTING = "board";
const SYNC_MS = 60_000;
/** Changes that come together are sent together. */
const SOON_MS = 1000;

const TEXT_FIELDS: ReadonlyArray<CardField> = ["title", "description", "criteria"];
const BOARD_ONLY_FIELDS = ["state", "priority", "line", "project", "modules"] as const;

const StateSchema = z.object({
  board: z.object({ id: z.string(), number: z.number(), url: z.string() }),
  error: z.string(),
  /** `null` until the board has its columns and fields. */
  fields: BoardFieldsSchema.nullable(),
  lastSyncAt: z.string().nullable(),
  /** Repositories already linked to the board. */
  linked: z.array(z.string()),
  unassigned: z.number()
});

type State = z.infer<typeof StateSchema>;
type Ready = State & { fields: NonNullable<State["fields"]> };
type CardRow = typeof cards.$inferSelect;
type Refusals = {
  guard(title: string, work: () => Promise<void>): Promise<void>;
  list: Array<string>;
};

/** The one rule of what may leave the machine: a task kept local or about security never does. */
function publishable(task: Task): boolean {
  return !task.localOnly && task.checkKind !== CheckKind.SECURITY;
}

function keyOf<Key extends string>(names: Record<Key, string>, name: string | undefined): Key | undefined {
  return (Object.keys(names) as Array<Key>).find((key) => names[key] === name);
}

const NOTHING: CardSnapshot = {
  criteria: null,
  description: null,
  line: null,
  modules: null,
  priority: null,
  project: null,
  state: null,
  title: null
};

function isClosed(content: CardContent): boolean {
  return content.kind === "issue" && content.closed;
}

/** GitHub said no to this one card; the others can still be synchronized. */
function concernsOneCard(error: unknown): error is ServiceError {
  return error instanceof ServiceError && error.code === ServiceErrorCode.VALIDATION;
}

/** What the card says now, in the task's terms. */
function remoteValues(item: RemoteItem, base: CardSnapshot, wasClosed: boolean): CardSnapshot {
  const { content, fields } = item;
  const body = parseBody(content.body);
  /** Closing an issue makes the task done, once: after that its column decides again. */
  const closedNow = isClosed(content) && !wasClosed;
  return {
    criteria: body.criteria ?? (base.criteria ? null : ""),
    description: body.description,
    line: fields.line,
    modules: fields.modules ?? (base.modules === null ? null : ""),
    priority: fields.priority,
    project: fields.project ?? (base.project === null ? null : ""),
    state: closedNow ? BOARD_STATES.done : fields.state,
    title: content.title || null
  };
}

type Pulled = {
  input: TaskInput;
  taken: Array<CardField>;
  refused: Array<{ field: CardField; reason: string }>;
  /** A ready task whose text was changed on GitHub goes back to Ideas. */
  isUnseen: boolean;
};

type PullContext = {
  projects: Array<Project>;
  /** The task's column and project follow its open run. */
  hasRun: boolean;
  /** Anyone who wrote the issue can change its text. */
  isIssue: boolean;
};

/** Puts the card's changes on a task, by the same rules as a change made in the app. */
function pulled(task: Task, offered: Partial<CardValues>, { hasRun, isIssue, projects }: PullContext): Pulled {
  const { checkKind } = task;
  const before = inputOf(task);
  const input: TaskInput = { ...before };
  const refused: Pulled["refused"] = [];
  function refuse(field: CardField, reason: string): void {
    refused.push({ field, reason });
  }

  /** The plan the user approved says what a slice covers; its card does not change that. */
  const fixed: ReadonlyArray<CardField> = task.kind === TaskKind.SLICE ? ["criteria", "modules", "project"] : [];
  for (const field of fixed) {
    if (offered[field] !== undefined) refuse(field, i18next.t("boardSync:reasons.sliceFixed"));
  }
  const changes: Partial<CardValues> = Object.fromEntries(
    Object.entries(offered).filter(([field]) => !fixed.includes(field as CardField))
  );

  if (changes.title !== undefined) input.title = changes.title.trim();
  if (changes.description !== undefined) input.description = changes.description;
  if (changes.criteria !== undefined) input.criteria = changes.criteria.split("\n").filter(Boolean);
  if (changes.priority !== undefined) {
    const priority = keyOf(BOARD_PRIORITIES, changes.priority);
    if (priority) input.priority = priority;
    else refuse("priority", i18next.t("boardSync:reasons.unknownValue"));
  }
  if (changes.line !== undefined) {
    const line = keyOf(BOARD_LINES, changes.line);
    if (line) input.line = line;
    else refuse("line", i18next.t("boardSync:reasons.unknownValue"));
  }
  if (changes.project !== undefined) {
    const name = changes.project.trim().toLowerCase();
    const project = projects.find((item) => item.name.toLowerCase() === name);
    if (!project) refuse("project", i18next.t("boardSync:reasons.noProject"));
    else if (hasRun && project.id !== task.projectId) refuse("project", i18next.t("boardSync:reasons.followsRun"));
    else if (checkKind && project.id !== task.projectId)
      refuse("project", i18next.t("boardSync:reasons.guardTaskStays"));
    else if (project.id !== task.projectId) {
      input.projectId = project.id;
      input.modulePaths = [];
      input.memberId = null;
    }
  }
  if (changes.modules !== undefined) {
    const modules = projects.find((item) => item.id === input.projectId)?.modules ?? [];
    const names = changes.modules
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean);
    const paths = names.map((name) => modules.find((module) => module.name.toLowerCase() === name)?.path);
    if (paths.every((path) => path !== undefined)) input.modulePaths = [...new Set(paths)];
    else refuse("modules", i18next.t("boardSync:reasons.noModule"));
  }
  if (changes.state !== undefined) {
    const state = keyOf(BOARD_STATES, changes.state);
    if (!state) refuse("state", i18next.t("boardSync:reasons.unknownColumn"));
    else if (hasRun && state !== before.state) refuse("state", i18next.t("boardSync:reasons.followsRun"));
    else input.state = state;
  }
  /** What the foreman takes is what the user saw when they called it ready, not what its author wrote since. */
  const hasNewText = TEXT_FIELDS.some((field) => changes[field] !== undefined);
  const isUnseen = isIssue && hasNewText && !hasRun && input.state === TaskState.READY;
  if (isUnseen) input.state = TaskState.IDEA;
  if (missingCriteria(input) && input.state !== before.state) {
    input.state = before.state;
    refuse("state", i18next.t("boardSync:reasons.criteriaToStart"));
  }
  if (missingCriteria(input)) {
    input.criteria = before.criteria;
    refuse("criteria", i18next.t("boardSync:reasons.criteriaNeeded"));
  }

  const no = new Set(refused.map((item) => item.field));
  const taken = (Object.keys(changes) as Array<CardField>).filter((field) => !no.has(field));
  return { input, isUnseen, refused, taken };
}

export type BoardSync = ReturnType<typeof createBoardSync>;

export function createBoardSync(options: {
  database: AppDatabase;
  client: BoardClient;
  repository: CatalogRepository;
  tasks: TaskRepository;
  title?: string;
  now?(): Date;
}) {
  const { database, client, repository, tasks, title = "Szumworks", now = () => new Date() } = options;
  const { orm } = database;
  /** Everything that writes to the board goes through one line, one thing at a time. */
  let line: Promise<unknown> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;
  let soon: NodeJS.Timeout | undefined;
  let stopped = false;

  function serial<T>(work: () => Promise<T>): Promise<T> {
    const done = line.then(work);
    line = done.catch(() => undefined);
    return done;
  }

  function state(): State | null {
    const row = orm.select().from(settings).where(eq(settings.key, SETTING)).get();
    return row ? StateSchema.parse(row.value) : null;
  }

  function save(value: State): void {
    const row = { key: SETTING, updatedAt: now(), value };
    orm.insert(settings).values(row).onConflictDoUpdate({ set: row, target: settings.key }).run();
  }

  function saveCard(row: CardRow): void {
    orm.insert(cards).values(row).onConflictDoUpdate({ set: row, target: cards.itemId }).run();
  }

  function forgetCard(itemId: string): void {
    orm.delete(cards).where(eq(cards.itemId, itemId)).run();
  }

  function cardOfTask(taskId: string): CardRow | undefined {
    return orm.select().from(cards).where(eq(cards.taskId, taskId)).get();
  }

  function note(taskId: string, text: string): void {
    orm.insert(taskHistory).values({ at: now(), taskId, text }).run();
  }

  function check<T>([error, data]: Result<T>): T {
    if (error) throw error;
    return data;
  }

  function status(): BoardStatus {
    const current = state();
    return {
      connected: Boolean(current?.fields),
      error: current?.error ?? "",
      lastSyncAt: current?.lastSyncAt ?? null,
      unassigned: current?.unassigned ?? 0,
      url: current?.board.url ?? null
    };
  }

  /** Brings a card and its task together and sends the card what it lacks. */
  async function reconcile(board: Ready, task: Task, card: CardRow, item: RemoteItem, projects: Array<Project>) {
    const project = projects.find((found) => found.id === task.projectId);
    if (!project) return;
    const local = valuesOf(task, project);
    const remote = remoteValues(item, card.snapshot, card.closed);
    const { agreed, conflicts, pull } = merge(card.snapshot, local, remote);
    let current = task;

    if (Object.keys(pull).length > 0) {
      const { input, isUnseen, refused, taken } = pulled(task, pull, {
        hasRun: tasks.hasRun(task.id),
        isIssue: item.content.kind === "issue",
        projects
      });
      /** With nothing to take over, saving would only announce a change that did not happen. */
      const [error, updated] = taken.length > 0 ? tasks.update(task.id, input) : [null, task];
      if (error) note(task.id, i18next.t("boardSync:changeRefused", { reason: error.message }));
      else {
        current = updated;
        for (const field of taken) {
          const label = i18next.t(`boardSync:fields.${field}`);
          if (conflicts.includes(field)) {
            note(task.id, i18next.t("boardSync:conflict", { field: label, previous: local[field] }));
          } else {
            const change = TEXT_FIELDS.includes(field)
              ? i18next.t("boardSync:fieldChanged", { field: label })
              : i18next.t("boardSync:valueChanged", { field: label, from: local[field], to: pull[field] ?? "" });
            note(task.id, change);
          }
        }
        if (isUnseen) note(task.id, i18next.t("boardSync:textUnseen"));
        for (const { field, reason } of refused) {
          note(task.id, i18next.t("boardSync:fieldRefused", { field: i18next.t(`boardSync:fields.${field}`), reason }));
        }
      }
    }

    const final = valuesOf(current, projects.find((found) => found.id === current.projectId) ?? project);
    /** The base is what the card holds; each write that succeeds moves it to what was sent. */
    const snapshot: CardSnapshot = { ...remote, ...agreed };
    /** A lost criteria section says nothing: what was agreed stays until it is written back. */
    if (remote.criteria === null) snapshot.criteria = card.snapshot.criteria;
    /** A just closed issue counts as done while its column may still say something else. */
    const written: CardSnapshot = { ...remote, state: item.fields.state };
    if (remote.state !== written.state) snapshot.state = written.state;
    const issueUrl = item.content.kind === "issue" ? item.content.url : null;
    const row: CardRow = { ...card, closed: isClosed(item.content), issueUrl, snapshot };
    saveCard(row);
    if (!publishable(current)) return;

    if (TEXT_FIELDS.some((field) => final[field] !== remote[field])) {
      const body = bodyOf(final.description, final.criteria, current.id);
      check(await client.setText(item.content, final.title, body));
      for (const field of TEXT_FIELDS) snapshot[field] = final[field];
      saveCard(row);
    }
    for (const field of BOARD_ONLY_FIELDS) {
      if (final[field] === written[field]) continue;
      /** A field that was never set and has nothing to say needs no call. */
      if (!(final[field] === "" && written[field] === null)) {
        check(await client.setField(board.board.id, item.id, board.fields, field, final[field]));
      }
      snapshot[field] = final[field];
      saveCard(row);
    }
  }

  async function link(board: Ready, projects: Array<Project>): Promise<void> {
    for (const project of projects) {
      const slug = repositorySlug(project.remoteUrl);
      if (!slug || board.linked.includes(slug)) continue;
      const [error, repositoryId] = await client.repositoryId(slug);
      const [linkError] = error ? [error] : await client.link(board.board.id, repositoryId);
      if (linkError) {
        /** Tried again at the next synchronization; the cards do not depend on it. */
        log.warn("Link repository failed", { error: linkError, slug });
        continue;
      }
      board.linked.push(slug);
      save(board);
    }
  }

  /** What GitHub refused during one synchronization, card by card. */
  function collectRefusals() {
    const list: Array<string> = [];
    return {
      async guard(title: string, work: () => Promise<void>): Promise<void> {
        try {
          await work();
        } catch (error) {
          if (!concernsOneCard(error)) throw error;
          log.warn("GitHub refused a card", { error });
          list.push(i18next.t("boardSync:cardRefused", { reason: error.message, title }));
        }
      },
      list
    };
  }

  /**
   * Cards the app knows: removed, dropped or brought together with their task. A removed card leaves
   * `items`, so the list read before the removal cannot bring its task back.
   */
  async function known(board: Ready, items: Map<string, RemoteItem>, projects: Array<Project>, refusals: Refusals) {
    for (const card of orm.select().from(cards).all()) {
      if (stopped) return;
      const task = check(tasks.list()).find((found) => found.id === card.taskId);
      let item = items.get(card.itemId) ?? null;
      /** Missing from the list is not yet gone: ask for the card by itself. */
      if (!item) item = check(await client.item(card.itemId));

      if (!(task && publishable(task))) {
        if (item && !item.archived) check(await client.remove(board.board.id, card.itemId));
        forgetCard(card.itemId);
        items.delete(card.itemId);
        if (task) note(task.id, i18next.t("boardSync:keptLocal"));
      } else if (!item || item.archived) {
        forgetCard(card.itemId);
        if (task.state !== TaskState.DONE) {
          check(tasks.update(task.id, { ...inputOf(task), localOnly: true }));
          note(task.id, i18next.t("boardSync:cardGone"));
        }
      } else {
        await refusals.guard(task.title, () => reconcile(board, task, card, item, projects));
      }
    }
  }

  /** Cards made on GitHub, and cards whose link was lost. Returns how many name no project. */
  async function unknown(board: Ready, items: Array<RemoteItem>, projects: Array<Project>, refusals: Refusals) {
    let unassigned = 0;
    const linked = new Set(
      orm
        .select()
        .from(cards)
        .all()
        .map((card) => card.itemId)
    );
    for (const item of items.filter((found) => !(found.archived || linked.has(found.id)))) {
      if (stopped) break;
      const body = parseBody(item.content.body);
      const own = check(tasks.list()).find((task) => task.id === body.taskId);
      if (own) {
        if (cardOfTask(own.id) || !publishable(own)) continue;
        const ids = { contentId: item.content.id, itemId: item.id, taskId: own.id };
        const card = { ...ids, closed: false, issueUrl: null, snapshot: NOTHING };
        await refusals.guard(own.title, () => reconcile(board, own, card, item, projects));
        continue;
      }
      const name = item.fields.project?.trim().toLowerCase();
      const project = projects.find((found) => found.name.toLowerCase() === name);
      if (!(project && item.content.title.trim())) {
        unassigned += 1;
        continue;
      }
      const remote = remoteValues(item, NOTHING, false);
      const modules = (item.fields.modules ?? "").split(",").map((module) => module.trim().toLowerCase());
      const input: TaskInput = {
        criteria: (remote.criteria ?? "").split("\n").filter(Boolean),
        description: remote.description ?? "",
        kind: TaskKind.TASK,
        line: keyOf(BOARD_LINES, item.fields.line ?? undefined) ?? "maintenance",
        localOnly: false,
        memberId: null,
        modulePaths: project.modules.filter((m) => modules.includes(m.name.toLowerCase())).map((m) => m.path),
        priority: keyOf(BOARD_PRIORITIES, item.fields.priority ?? undefined) ?? "medium",
        projectId: project.id,
        state: keyOf(BOARD_STATES, remote.state ?? undefined) ?? TASK_STATES[0] ?? TaskState.IDEA,
        title: item.content.title.trim()
      };
      const held = missingCriteria(input);
      /** Its author may have changed the text after the card was called ready. */
      const isUnseen = item.content.kind === "issue" && input.state === TaskState.READY;
      const task = check(tasks.create(held || isUnseen ? { ...input, state: TaskState.IDEA } : input));
      note(task.id, i18next.t("boardSync:addedOnGithub"));
      if (held) note(task.id, i18next.t("boardSync:backToIdeas"));
      else if (isUnseen) note(task.id, i18next.t("boardSync:textUnseen"));
      const ids = { contentId: item.content.id, itemId: item.id, taskId: task.id };
      const card = { ...ids, closed: isClosed(item.content), issueUrl: null, snapshot: remote };
      /** Saved first: a refusal further on must not import the card a second time. */
      saveCard(card);
      await refusals.guard(task.title, () => reconcile(board, task, card, item, projects));
    }
    return unassigned;
  }

  /** Tasks that have no card yet get a draft. */
  async function create(board: Ready, projects: Array<Project>, refusals: Refusals): Promise<void> {
    async function draft(task: Task, project: Project): Promise<void> {
      const values = valuesOf(task, project);
      const body = bodyOf(values.description, values.criteria, task.id);
      const { contentId, itemId } = check(await client.createDraft(board.board.id, values.title, body));
      const snapshot = {
        ...NOTHING,
        criteria: values.criteria,
        description: values.description,
        title: values.title
      };
      const card = { closed: false, contentId, issueUrl: null, itemId, snapshot, taskId: task.id };
      saveCard(card);
      const fields = { line: null, modules: null, priority: null, project: null, state: null };
      const content = { body, id: contentId, kind: "draft" as const, title: values.title };
      await reconcile(board, task, card, { archived: false, content, fields, id: itemId }, projects);
    }

    for (const { id } of check(tasks.list())) {
      if (stopped) return;
      /** Read again here: earlier uploads take a while, and the task may have been made local since. */
      const task = check(tasks.list()).find((found) => found.id === id);
      const project = task && projects.find((found) => found.id === task.projectId);
      if (!(task && project) || task.state === TaskState.DONE || !publishable(task) || cardOfTask(id)) continue;
      await refusals.guard(task.title, () => draft(task, project));
    }
  }

  async function cycle(): Promise<void> {
    const current = state();
    if (!current?.fields) return;
    const board: Ready = { ...current, fields: current.fields };
    try {
      const contents = check(await client.read(board.board.id));
      if (contents.isPublic) {
        throw new ServiceError(ServiceErrorCode.PERMISSION_DENIED, i18next.t("boardSync:public"));
      }
      const missing = [
        ...Object.values(BOARD_STATES).filter((name) => !contents.options.state.includes(name)),
        ...Object.values(BOARD_PRIORITIES).filter((name) => !contents.options.priority.includes(name)),
        ...Object.values(BOARD_LINES).filter((name) => !contents.options.line.includes(name))
      ];
      if (missing.length > 0) {
        throw new ServiceError(
          ServiceErrorCode.VALIDATION,
          i18next.t("boardSync:missingNames", { names: missing.join(", ") })
        );
      }
      const projects = check(repository.list());
      await link(board, projects);
      const items = new Map(contents.items.map((item) => [item.id, item]));
      const refusals = collectRefusals();
      await known(board, items, projects, refusals);
      board.unassigned = await unknown(board, [...items.values()], projects, refusals);
      await create(board, projects, refusals);
      save({ ...board, error: refusals.list.join(" "), lastSyncAt: now().toISOString() });
    } catch (error) {
      /** What was not sent stays different from its card, so the next synchronization sends it. */
      log.warn("Board synchronization failed", { error });
      save({ ...board, error: categorizeServiceError(error, "Board synchronization").message });
    }
  }

  function sync(): Promise<BoardStatus> {
    return serial(async () => {
      if (!stopped) await cycle();
      return status();
    });
  }

  function background(): void {
    void sync().catch((error: unknown) => log.error("Board synchronization crashed", { error }));
  }

  async function newState(): Promise<State> {
    const board = check(await client.create(title));
    const created: State = { board, error: "", fields: null, lastSyncAt: null, linked: [], unassigned: 0 };
    /** Kept at once, so a failure further on never makes a second board. */
    save(created);
    return created;
  }

  return {
    /** What the panel of a task shows about its card. */
    card(taskId: string): Result<TaskCard> {
      try {
        const task = check(tasks.list()).find((found) => found.id === taskId);
        if (!task) return [new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTask")), null];
        const row = cardOfTask(taskId);
        const [projectError, project] = repository.find(task.projectId);
        if (projectError) return [projectError, null];
        const slug = repositorySlug(project.remoteUrl);
        const values = valuesOf(task, project);
        const history = orm
          .select()
          .from(taskHistory)
          .where(eq(taskHistory.taskId, taskId))
          .orderBy(asc(taskHistory.id))
          .all()
          .map(({ at, text }) => ({ at: at.toISOString(), text }));
        return [
          null,
          {
            history,
            issueUrl: row?.issueUrl ?? null,
            kind: row ? (row.issueUrl ? "issue" : "draft") : "none",
            publish:
              row && !row.issueUrl && slug && publishable(task)
                ? {
                    body: bodyOf(values.description, values.criteria, task.id),
                    repository: slug,
                    title: values.title
                  }
                : null
          }
        ];
      } catch (error) {
        return [categorizeServiceError(error, "Card"), null];
      }
    },

    /** Creates the private board, or finishes one that was left half-made. */
    connect: (): Promise<Result<BoardStatus>> =>
      serial(async (): Promise<Result<BoardStatus>> => {
        try {
          const current = state() ?? (await newState());
          if (!current.fields) {
            const fields = check(
              await client.prepare(current.board.id, {
                line: Object.values(BOARD_LINES),
                priority: [BOARD_PRIORITIES.high, BOARD_PRIORITIES.medium, BOARD_PRIORITIES.low],
                state: TASK_STATES.map((item) => BOARD_STATES[item])
              })
            );
            save({ ...current, error: "", fields });
          }
          await cycle();
          return [null, status()];
        } catch (error) {
          return [categorizeServiceError(error, "Create board"), null];
        }
      }),

    /** Forgets the board; it stays on GitHub. */
    disconnect: (): Promise<BoardStatus> =>
      serial(async () => {
        orm.transaction(() => {
          orm.delete(cards).run();
          orm.delete(settings).where(eq(settings.key, SETTING)).run();
        });
        return status();
      }),

    async idle(): Promise<void> {
      await line;
    },

    /** Turns a task's draft into an issue of its repository, if it still reads as it was shown. */
    publish: (taskId: string, shown: { title: string; body: string }): Promise<Result<true>> =>
      serial(async (): Promise<Result<true>> => {
        try {
          /** The draft gets the latest text first. */
          await cycle();
          const current = state();
          const task = check(tasks.list()).find((found) => found.id === taskId);
          const row = cardOfTask(taskId);
          if (!(current?.fields && task && row) || row.issueUrl || !publishable(task)) {
            return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:cannotPublish")), null];
          }
          if (current.error) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, current.error), null];
          const [projectError, project] = repository.find(task.projectId);
          if (projectError) return [projectError, null];
          const slug = repositorySlug(project.remoteUrl);
          if (!slug) {
            return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noGithubRepository")), null];
          }
          const values = valuesOf(task, project);
          const body = bodyOf(values.description, values.criteria, task.id);
          if (values.title !== shown.title || body !== shown.body) {
            return [new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:taskTextChanged")), null];
          }
          const repositoryId = check(await client.repositoryId(slug));
          const { contentId, itemId, url } = check(await client.convert(row.itemId, repositoryId));
          orm.transaction(() => {
            forgetCard(row.itemId);
            saveCard({ ...row, contentId, issueUrl: url, itemId });
          });
          note(taskId, i18next.t("boardSync:converted", { url }));
          return [null, true];
        } catch (error) {
          return [categorizeServiceError(error, "Publish issue"), null];
        }
      }),

    /** Whether the task's text is already public. */
    published: (taskId: string): boolean => Boolean(cardOfTask(taskId)?.issueUrl),

    /** Synchronizes shortly, after a change made here. */
    request(): void {
      if (stopped || soon) return;
      soon = setTimeout(() => {
        soon = undefined;
        background();
      }, SOON_MS);
      soon.unref();
    },

    start(): void {
      if (stopped) return;
      background();
      timer = setInterval(background, SYNC_MS);
      timer.unref();
    },

    status,

    stop(): void {
      stopped = true;
      clearInterval(timer);
      clearTimeout(soon);
    },

    sync
  };
}
