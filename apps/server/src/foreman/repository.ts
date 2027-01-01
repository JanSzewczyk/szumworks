import { DEFAULT_ROUTINE_DAYS, ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { RunCard } from "@szumworks/shared/schemas/run";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { TaskState } from "@szumworks/shared/types/task";
import { and, asc, desc, eq, lte, sql } from "drizzle-orm";
import type { TaskRepository } from "#board/repository";
import type { AppDatabase } from "#db/client";
import { hasOpenRun } from "#db/open-runs";
import { cards as boardCards, routineCards, routines, runs } from "#db/schema";

const DAY_MS = 24 * 60 * 60_000;

type RoutineRow = typeof routines.$inferSelect;

/** When the next card about the same thing may be made. */
export const Repeat = {
  /** When the previous one is done or gone. */
  AFTER_DONE: "after-done",
  /** Never: a card the user removed was an answer. */
  NEVER: "never"
} as const;

export type Repeat = (typeof Repeat)[keyof typeof Repeat];

/** What the card is about, in the server's words. A model never chooses it. */
export type KeyedCard = { key: string; input: TaskInput; id?: string };

/** The card of the change a routine prepares, which it goes on using while it is open. */
const CHANGE_KEY = "change";

export type RoutineRepository = ReturnType<typeof createRoutineRepository>;

/** The routines of each project and the cards they made. Reads and writes throw, like those of the runs. */
export function createRoutineRepository(
  { orm }: AppDatabase,
  { now = () => new Date(), tasks }: { now?(): Date; tasks: TaskRepository }
) {
  function stored(projectId: string, kind: RoutineKind): RoutineRow {
    const row = orm
      .select()
      .from(routines)
      .where(and(eq(routines.projectId, projectId), eq(routines.kind, kind)))
      .get();
    return (
      row ?? {
        enabled: false,
        intervalDays: DEFAULT_ROUTINE_DAYS[kind],
        kind,
        lastRunAt: null,
        memberId: null,
        message: "",
        nextRunAt: null,
        projectId,
        runId: null
      }
    );
  }

  function save(row: RoutineRow): void {
    orm
      .insert(routines)
      .values(row)
      .onConflictDoUpdate({ set: row, target: [routines.projectId, routines.kind] })
      .run();
  }

  function toRoutine(row: RoutineRow): Routine {
    return {
      ...row,
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      nextRunAt: row.nextRunAt?.toISOString() ?? null
    };
  }

  function cardsAbout(projectId: string, kind: RoutineKind, key: string) {
    const about = and(eq(routineCards.projectId, projectId), eq(routineCards.kind, kind), eq(routineCards.key, key));
    return orm.select().from(routineCards).where(about).orderBy(desc(routineCards.id)).all();
  }

  function taskOf({ taskId }: { taskId: string | null }): Task | null {
    return taskId === null ? null : tasks.find(taskId);
  }

  function isOpen(task: Task | null): boolean {
    return task !== null && task.state !== TaskState.DONE;
  }

  function isTaken(projectId: string, kind: RoutineKind, key: string, repeat: Repeat): boolean {
    const earlier = cardsAbout(projectId, kind, key);
    return repeat === Repeat.NEVER ? earlier.length > 0 : earlier.some((card) => isOpen(taskOf(card)));
  }

  function record(run: { id: string; projectId: string }, kind: RoutineKind, key: string, task: Task | null): void {
    orm
      .insert(routineCards)
      .values({
        createdAt: now(),
        key,
        kind,
        projectId: run.projectId,
        runId: run.id,
        taskId: task?.id ?? null,
        title: task?.title ?? ""
      })
      .onConflictDoNothing()
      .run();
  }

  return {
    /** Makes the cards that are not there yet, all or none, and returns how many it made. */
    addCards(
      run: { id: string; projectId: string },
      kind: RoutineKind,
      { cards, repeat, seen = [] }: { cards: ReadonlyArray<KeyedCard>; repeat: Repeat; seen?: ReadonlyArray<string> }
    ): number {
      return orm.transaction(() => {
        /** Looked at before the first card, because one report may lead to several. */
        const taken = new Set(cards.map((card) => card.key).filter((key) => isTaken(run.projectId, kind, key, repeat)));
        for (const key of seen) record(run, kind, key, null);
        let made = 0;
        for (const { id, input, key } of cards) {
          if (taken.has(key)) continue;
          const [error, task] = tasks.create(input, id);
          if (error) throw error;
          record(run, kind, key, task);
          made += 1;
        }
        return made;
      });
    },

    /** Shows the change of a routine on the board, once there is one. */
    addChange(run: { id: string; projectId: string; taskId: string }, kind: RoutineKind, input: TaskInput): void {
      orm.transaction(() => {
        const [error, task] = tasks.create(input, run.taskId);
        if (error) throw error;
        record(run, kind, CHANGE_KEY, task);
      });
    },

    cardsOf(runId: string): Array<RunCard> {
      return orm
        .select()
        .from(routineCards)
        .where(eq(routineCards.runId, runId))
        .orderBy(asc(routineCards.id))
        .all()
        .flatMap(({ key, taskId, title }) => {
          if (taskId === null || key === CHANGE_KEY) return [];
          const task = tasks.find(taskId);
          return [{ exists: task !== null, taskId, title: task?.title ?? title }];
        });
    },

    /** The card of an earlier change that was not merged; the next one takes its place. */
    changeCard(projectId: string, kind: RoutineKind): string | null {
      const task = cardsAbout(projectId, kind, CHANGE_KEY).map(taskOf).find(isOpen);
      return task && !tasks.hasRun(task.id) ? task.id : null;
    },

    configure(projectId: string, kind: RoutineKind, settings: RoutineSettings): Routine {
      const row = stored(projectId, kind);
      const switchedOn = settings.enabled && !row.enabled;
      const planned = row.lastRunAt ? new Date(row.lastRunAt.getTime() + settings.intervalDays * DAY_MS) : now();
      const nextRunAt = settings.enabled ? (switchedOn ? now() : planned) : null;
      save({ ...row, ...settings, message: "", nextRunAt });
      return toRoutine(stored(projectId, kind));
    },

    /** The ones whose time has come, the longest waiting first. */
    due(): Array<Routine> {
      return orm
        .select()
        .from(routines)
        .where(and(eq(routines.enabled, true), lte(routines.nextRunAt, now())))
        .orderBy(asc(routines.nextRunAt))
        .all()
        .map(toRoutine);
    },

    find: (projectId: string, kind: RoutineKind): Routine => toRoutine(stored(projectId, kind)),

    hasCard: (projectId: string, kind: RoutineKind, key: string): boolean =>
      cardsAbout(projectId, kind, key).length > 0,

    /** A routine never overtakes its own earlier run. */
    hasOpenRun(projectId: string, kind: RoutineKind): boolean {
      return hasOpenRun(orm, sql`${runs.projectId} = ${projectId} and ${runs.flow} = ${kind}`);
    },

    /** Whether the board already has a card for a GitHub issue. */
    isOnBoard: (issueUrl: string): boolean =>
      orm.select({ itemId: boardCards.itemId }).from(boardCards).where(eq(boardCards.issueUrl, issueUrl)).get() !==
      undefined,

    list: (projectIds: ReadonlyArray<string>): Array<Routine> =>
      projectIds.flatMap((projectId) => ROUTINE_KINDS.map((kind) => toRoutine(stored(projectId, kind)))),

    /** Says why a routine is still waiting. Its time stays as it was, so it starts as soon as it can. */
    postpone(projectId: string, kind: RoutineKind, message: string): void {
      const row = stored(projectId, kind);
      if (row.message !== message) save({ ...row, message });
    },

    /**
     * Plans the next time from now, whatever was missed. Called in the transaction that creates the run, so a
     * crash leaves either both or neither.
     */
    started(projectId: string, kind: RoutineKind, runId: string): void {
      const row = stored(projectId, kind);
      const time = now();
      const nextRunAt = row.enabled ? new Date(time.getTime() + row.intervalDays * DAY_MS) : null;
      save({ ...row, lastRunAt: time, message: "", nextRunAt, runId });
    }
  };
}
