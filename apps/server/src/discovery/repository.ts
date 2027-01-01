import { randomUUID } from "node:crypto";
import { MAX_PROPOSALS } from "@szumworks/shared/constants/improvement";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type {
  DiscoverySettings,
  Improvement,
  ImprovementEvidence,
  ProjectDiscovery
} from "@szumworks/shared/schemas/improvement";
import type { TaskInput } from "@szumworks/shared/schemas/task";
import { type ImprovementSize, ImprovementState } from "@szumworks/shared/types/improvement";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { TaskState } from "@szumworks/shared/types/task";
import { inputOf } from "@szumworks/shared/utils/task";
import { and, desc, eq, gte } from "drizzle-orm";
import i18next from "i18next";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { discovery, improvements } from "#db/schema";
import { type Evidence, openNotes } from "#discovery/evidence";
import { Repeat, type RoutineRepository } from "#foreman/repository";
import { likeness, SIMILAR, wordsOf } from "#lib/likeness";

const MONTH_MS = 30 * 24 * 60 * 60_000;

type Row = typeof improvements.$inferSelect;

/** A proposal as the server took it from a session: the card, and the names of the evidence it refers to. */
export type Proposal = { input: TaskInput; size: ImprovementSize; evidence: ReadonlyArray<string> };

/** Why a proposal became no card. Each names its text in the `routine` namespace. */
export type LeftOut = { title: string; reason: "evidence" | "limit" | "open" | "rejected" };

export type DiscoveryRepository = ReturnType<typeof createDiscoveryRepository>;

/** What the searches have found in each project, what they proposed and what the user said to it. */
export function createDiscoveryRepository(
  { orm }: AppDatabase,
  {
    closed,
    now = () => new Date(),
    projects,
    routines,
    tasks
  }: {
    /** Folders that are never notes: credentials and the app's own data. */
    closed(): ReadonlyArray<string>;
    now?(): Date;
    projects: CatalogRepository;
    routines: RoutineRepository;
    tasks: TaskRepository;
  }
) {
  function attempt<T>(resource: string, work: () => T): Result<T> {
    try {
      return [null, orm.transaction(() => work())];
    } catch (error) {
      return [error instanceof ServiceError ? error : categorizeServiceError(error, resource), null];
    }
  }

  function stored(projectId: string) {
    return (
      orm.select().from(discovery).where(eq(discovery.projectId, projectId)).get() ?? {
        notesFolder: "",
        projectId,
        seen: []
      }
    );
  }

  function save(row: ReturnType<typeof stored>): void {
    orm.insert(discovery).values(row).onConflictDoUpdate({ set: row, target: discovery.projectId }).run();
  }

  function rowsOf(projectId: string, state: ImprovementState): Array<Row> {
    const ofProject = and(eq(improvements.projectId, projectId), eq(improvements.state, state));
    return orm.select().from(improvements).where(ofProject).orderBy(desc(improvements.createdAt)).all();
  }

  function toImprovement({ createdAt, decidedAt, knownAtDecision, ...row }: Row): Improvement {
    return { ...row, createdAt: createdAt.toISOString(), decidedAt: decidedAt?.toISOString() ?? null };
  }

  function isLike(first: string, second: string): boolean {
    return likeness(wordsOf(first), wordsOf(second)) >= SIMILAR;
  }

  /** The same proposal: about the same evidence, or called nearly the same. */
  function isSame(row: Row, title: string, evidence: ReadonlyArray<Evidence>): boolean {
    return isLike(row.title, title) || evidence.some(({ id }) => row.evidence.some((known) => known.id === id));
  }

  /** Something the server did not know when the user said no. */
  function hasNews({ decidedAt, knownAtDecision }: Row, evidence: ReadonlyArray<Evidence>): boolean {
    return evidence.some(
      ({ id, level, since }) =>
        level > (knownAtDecision?.[id] ?? 0) &&
        (since === null || decidedAt === null || Date.parse(since) > decidedAt.getTime())
    );
  }

  function isDone(taskId: string): boolean {
    const task = tasks.find(taskId);
    return task === null || task.state === TaskState.DONE;
  }

  function reasonAgainst(
    projectId: string,
    title: string,
    evidence: ReadonlyArray<Evidence>,
    room: number
  ): LeftOut["reason"] | null {
    if (evidence.length === 0) return "evidence";
    const rejected = rowsOf(projectId, ImprovementState.REJECTED).filter((row) => isSame(row, title, evidence));
    if (rejected.some((row) => !hasNews(row, evidence))) return "rejected";
    const open = [
      ...rowsOf(projectId, ImprovementState.PROPOSED),
      ...rowsOf(projectId, ImprovementState.ACCEPTED).filter((row) => !isDone(row.taskId))
    ];
    const [error, cards] = tasks.list();
    if (error) throw error;
    const isOnBoard = cards.some(
      (task) => task.projectId === projectId && task.state !== TaskState.DONE && isLike(task.title, title)
    );
    if (isOnBoard || open.some((row) => isSame(row, title, evidence))) return "open";
    return room > 0 ? null : "limit";
  }

  function roomFor(projectId: string, runId: string | null): number {
    const ofRun = runId === null ? [] : orm.select().from(improvements).where(eq(improvements.runId, runId)).all();
    const open = rowsOf(projectId, ImprovementState.PROPOSED).length;
    return MAX_PROPOSALS - Math.max(open, ofRun.length);
  }

  function shown({ id, source, text, url }: ImprovementEvidence): ImprovementEvidence {
    return { id, source, text, url };
  }

  return {
    /**
     * Makes cards of the proposals that hold, in their order, and says why it left the others out. Whatever a session
     * sends, it is held to the evidence of its own run, to the answers of the user and to the limit.
     */
    add(run: { id: string; projectId: string }, proposals: ReadonlyArray<Proposal>): Array<LeftOut> {
      return orm.transaction(() => {
        const left: Array<LeftOut> = [];
        const given = stored(run.projectId).seen.filter((item) => item.runId === run.id);
        for (const { evidence: names, input, size } of proposals) {
          const evidence = given.filter(({ id }) => names.includes(id));
          const reason = reasonAgainst(run.projectId, input.title, evidence, roomFor(run.projectId, run.id));
          if (reason) {
            left.push({ reason, title: input.title });
            continue;
          }
          const [id, taskId] = [randomUUID(), randomUUID()];
          const list = evidence.map(({ text, url }) => `- ${url ? `${text} (${url})` : text}`).join("\n");
          const description = [
            input.description,
            i18next.t("routine:proposal.evidence", { evidence: list }),
            i18next.t("routine:proposal.size", { context: size })
          ].join("\n\n");
          routines.addCards(run, RoutineKind.DISCOVERY, {
            cards: [{ id: taskId, input: { ...input, description }, key: `improvement:${id}` }],
            repeat: Repeat.NEVER
          });
          orm
            .insert(improvements)
            .values({
              createdAt: now(),
              evidence: evidence.map(shown),
              id,
              projectId: run.projectId,
              runId: run.id,
              size,
              state: ImprovementState.PROPOSED,
              taskId,
              title: input.title
            })
            .run();
        }
        return left;
      });
    },

    /** Yes makes the card ready to be done, no takes it off the board. The card itself writes the answer down. */
    answer(id: string, isAccepted: boolean): Result<true> {
      return attempt("Answer proposal", () => {
        const row = orm.select().from(improvements).where(eq(improvements.id, id)).get();
        const task = row ? tasks.find(row.taskId) : null;
        if (!(row && task)) throw new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noProposal"));
        if (row.state !== ImprovementState.PROPOSED) {
          throw new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:proposalAnswered"));
        }
        const [error] = isAccepted
          ? tasks.update(task.id, { ...inputOf(task), state: TaskState.READY })
          : tasks.remove(task.id);
        if (error) throw error;
        return true as const;
      });
    },

    configure(projectId: string, { notesFolder }: DiscoverySettings): Result<DiscoverySettings> {
      return attempt("Save discovery settings", () => {
        const [error] = projects.find(projectId);
        if (error) throw error;
        if (notesFolder !== "" && openNotes(notesFolder, closed()) === null) {
          throw new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:notesClosed", { folder: notesFolder }));
        }
        save({ ...stored(projectId), notesFolder });
        return { notesFolder };
      });
    },

    /** Proposals that wait for an answer. */
    list: (): Result<Array<Improvement>> =>
      attempt("List proposals", () =>
        orm
          .select()
          .from(improvements)
          .where(eq(improvements.state, ImprovementState.PROPOSED))
          .orderBy(desc(improvements.createdAt))
          .all()
          .map(toImprovement)
      ),

    /** Checked at every reading: a folder can be moved, or replaced by a link, after it was set. */
    notesOf(projectId: string): { folder: string | null; isSet: boolean } {
      const { notesFolder } = stored(projectId);
      return { folder: notesFolder ? openNotes(notesFolder, closed()) : null, isSet: notesFolder !== "" };
    },

    rejected: (projectId: string): Array<string> =>
      rowsOf(projectId, ImprovementState.REJECTED).map((row) => row.title),

    /** Whether another proposal could be made at all. */
    room: (projectId: string): number => roomFor(projectId, null),

    /** Remembers what a search was given. Only this can be evidence, and only this is known when the user says no. */
    see(run: { id: string; projectId: string }, evidence: ReadonlyArray<Evidence>): void {
      orm.transaction(() => {
        const row = stored(run.projectId);
        const seen = new Map(row.seen.map((item) => [item.id, item]));
        for (const item of evidence) {
          const level = Math.max(item.level, seen.get(item.id)?.level ?? 0);
          seen.set(item.id, { ...item, level, runId: run.id });
        }
        save({ ...row, seen: [...seen.values()] });
      });
    },

    settings: (): Result<Array<ProjectDiscovery>> =>
      attempt("Read discovery settings", () => {
        const [error, all] = projects.list();
        if (error) throw error;
        const since = new Date(now().getTime() - MONTH_MS);
        return all.map(({ id }) => {
          const ofMonth = and(eq(improvements.projectId, id), gte(improvements.createdAt, since));
          const proposed = orm.select().from(improvements).where(ofMonth).all();
          const done = proposed.filter(({ taskId }) => tasks.find(taskId)?.state === TaskState.DONE);
          return {
            done: done.length,
            notesFolder: stored(id).notesFolder,
            projectId: id,
            proposals: proposed.length
          };
        });
      })
  };
}
