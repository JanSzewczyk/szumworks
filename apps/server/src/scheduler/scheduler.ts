import { getLogger } from "@logtape/logtape";
import { CHECK_KINDS, DEFAULT_INTERVALS } from "@szumworks/shared/constants/check";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { FolderState, LineKind } from "@szumworks/shared/types/project";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";
import { inputOf } from "@szumworks/shared/utils/task";
import { and, eq, lt } from "drizzle-orm";
import i18next from "i18next";

import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { checkRuns, checks } from "#db/schema";
import { problemKey, type RoutineRepository } from "#foreman/repository";
import type { Probe, Probes } from "#scheduler/probes";
import { checkKey, type WorkOrder } from "#work/order";

const log = getLogger(["app", "scheduler"]);

const TICK_MS = 30_000;

/** A check that could not run is tried again after this long, however rarely it normally runs. */
const RETRY_MINUTES = 60;

const HISTORY_MS = 13 * 7 * 24 * 60 * 60_000;

type CheckRow = typeof checks.$inferSelect;

/** Gates take minutes, so they have a worker of their own and never hold up the quick checks. */
type Line = "gate" | "quick";

type Job = { key: string; projectId: string; kind: CheckKind };

type Work = { job: Job; done: Promise<void>; startedAt: Date };

function lineOf({ kind }: Job): Line {
  return kind === CheckKind.GATE ? "gate" : "quick";
}

export type Scheduler = ReturnType<typeof createScheduler>;

export function createScheduler(options: {
  database: AppDatabase;
  repository: CatalogRepository;
  tasks: TaskRepository;
  /** What the user wants to go first. */
  order: Pick<WorkOrder, "arrange" | "keepChecks" | "release">;
  probes: Probes;
  /** What the name check looks at; it runs again as soon as this changes. */
  catalogFingerprint(): string;
  /** What the triage added to the tasks of the checks. */
  enrichments?: Pick<RoutineRepository, "enrichedKeys" | "forgetEnrichment">;
  /** Whether a task's text is already a public issue. */
  published?(taskId: string): boolean;
  now?(): Date;
}) {
  const {
    database,
    repository,
    tasks,
    order,
    probes,
    catalogFingerprint,
    enrichments,
    published,
    now = () => new Date()
  } = options;
  const { orm } = database;
  /** Checks of both lines that have not started, in the order they joined. Only in memory: a tick fills it again. */
  const queue: Array<Job> = [];
  /** What each worker does now. */
  const working = new Map<Line, Work>();
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;

  function stored(projectId: string, kind: CheckKind): CheckRow {
    const row = orm
      .select()
      .from(checks)
      .where(and(eq(checks.projectId, projectId), eq(checks.kind, kind)))
      .get();
    return (
      row ?? {
        enabled: false,
        fingerprint: null,
        intervalMinutes: DEFAULT_INTERVALS[kind],
        kind,
        lastRunAt: null,
        message: "",
        nextRunAt: null,
        outcome: null,
        projectId
      }
    );
  }

  function save(row: CheckRow): void {
    orm
      .insert(checks)
      .values(row)
      .onConflictDoUpdate({ set: row, target: [checks.projectId, checks.kind] })
      .run();
  }

  function workOn(key: string): Work | undefined {
    return [...working.values()].find(({ job }) => job.key === key);
  }

  function toCheck({ fingerprint, ...row }: CheckRow): Check {
    const key = checkKey(row.projectId, row.kind);
    return {
      ...row,
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      nextRunAt: row.nextRunAt?.toISOString() ?? null,
      running: workOn(key) !== undefined || queue.some((job) => job.key === key),
      runningSince: workOn(key)?.startedAt.toISOString() ?? null,
      taskId: tasks.openFromCheck(row.projectId, row.kind)[0]?.id ?? null
    };
  }

  function check(projectId: string, kind: CheckKind): Check {
    return toCheck(stored(projectId, kind));
  }

  /** Adds the run to the history and drops what has grown too old, of every check. */
  function remember(projectId: string, kind: CheckKind, outcome: CheckOutcome, at: Date): void {
    orm.insert(checkRuns).values({ at, kind, outcome, projectId }).run();
    orm
      .delete(checkRuns)
      .where(lt(checkRuns.at, new Date(at.getTime() - HISTORY_MS)))
      .run();
  }

  /** Opens, refreshes or closes the check's task. A check that could not run changes nothing. */
  function follow(projectId: string, kind: CheckKind, probe: Probe): void {
    if (probe.outcome === CheckOutcome.UNKNOWN) return;
    const open = tasks.openFromCheck(projectId, kind);
    if (probe.outcome === CheckOutcome.OK) {
      for (const task of open) {
        /** Its run decides where it stands; the next check closes it if it is still open then. */
        if (tasks.hasRun(task.id)) continue;
        const [error] = tasks.update(task.id, { ...inputOf(task), state: TaskState.DONE });
        if (error) throw error;
      }
      return;
    }
    const { title, description, criteria, priority, problem } = probe.finding;
    const [first] = open;
    if (first) {
      /** Once you have taken the task on, its text is yours. */
      if (first.state !== TaskState.IDEA) return;
      /** Nor is what a check says now published without you. */
      if (published?.(first.id)) return;
      const enriched = enrichments?.enrichedKeys(first.id) ?? [];
      /** The analysis stays while the same thing is broken; whether it still holds is for the triage to say. */
      if (problem !== undefined && enriched.some((key) => key.startsWith(problemKey(kind, first.id, problem)))) return;
      const isEnriched = enriched.length > 0;
      if (!isEnriched && first.title === title && first.description === description) return;
      const own = isEnriched ? { criteria, modulePaths: [] } : {};
      const [error] = tasks.update(first.id, { ...inputOf(first), ...own, description, title });
      if (error) throw error;
      if (isEnriched) enrichments?.forgetEnrichment(first.id);
      return;
    }
    const [error] = tasks.createFromCheck(
      {
        criteria,
        description,
        kind: TaskKind.TASK,
        line: LineKind.MAINTENANCE,
        localOnly: false,
        memberId: null,
        modulePaths: [],
        priority,
        projectId,
        state: TaskState.IDEA,
        title
      },
      kind
    );
    if (error) throw error;
  }

  async function execute({ kind, projectId }: Job): Promise<void> {
    const [projectError, project] = repository.find(projectId);
    if (projectError) return;
    const fingerprint = kind === CheckKind.NAMES ? catalogFingerprint() : null;
    let probe: Probe;
    try {
      probe =
        project.folderState === FolderState.OK
          ? await probes(project, kind)
          : { outcome: CheckOutcome.UNKNOWN, reason: i18next.t("checks:noProjectFolder") };
    } catch (error) {
      log.error("Check failed", { error, kind, projectId });
      probe = { outcome: CheckOutcome.UNKNOWN, reason: i18next.t("checks:failed") };
    }
    /** A check cut short by shutting down stays due and runs again at the next start. */
    if (stopped) return;
    if (repository.find(projectId)[0]) return;
    orm.transaction(() => {
      const row = stored(projectId, kind);
      const time = now();
      const minutes =
        probe.outcome === CheckOutcome.UNKNOWN ? Math.min(row.intervalMinutes, RETRY_MINUTES) : row.intervalMinutes;
      const message =
        probe.outcome === "problem" ? probe.finding.title : probe.outcome === "unknown" ? probe.reason : "";
      save({
        ...row,
        fingerprint,
        lastRunAt: time,
        message,
        nextRunAt: new Date(time.getTime() + minutes * 60_000),
        outcome: probe.outcome
      });
      remember(projectId, kind, probe.outcome, time);
      follow(projectId, kind, probe);
    });
    log.info("Check finished", { kind, outcome: probe.outcome, projectId });
  }

  /** In the order they are taken. */
  function waiting(): Array<Job> {
    return order.arrange(queue, ({ key }) => key);
  }

  /** Gives a free worker the first check of its line. */
  function startNext(line: Line): void {
    if (stopped || working.has(line)) return;
    const job = waiting().find((item) => lineOf(item) === line);
    if (!job) return;
    queue.splice(queue.indexOf(job), 1);
    order.release(job.key);
    const { kind, projectId } = job;
    const done = execute(job)
      .catch((error: unknown) => log.error("Save check result failed", { error, kind, projectId }))
      .then(() => {
        working.delete(line);
        startNext(line);
      });
    working.set(line, { done, job, startedAt: now() });
  }

  /** Does nothing for a check that is already queued or running. */
  function enqueue(projectId: string, kind: CheckKind): void {
    const job = { key: checkKey(projectId, kind), kind, projectId };
    if (stopped || workOn(job.key) || queue.some(({ key }) => key === job.key)) return;
    queue.push(job);
    /** Not at once: whoever fills the queue finishes first. */
    queueMicrotask(() => startNext(lineOf(job)));
  }

  function tick(): void {
    if (stopped) return;
    const time = now();
    const [projectsError, projects] = repository.list();
    if (projectsError) throw projectsError;
    const enabledProjects = new Set(projects.filter((project) => project.enabled).map((project) => project.id));
    let fingerprint: string | undefined;
    for (const row of orm.select().from(checks).where(eq(checks.enabled, true)).all()) {
      if (!enabledProjects.has(row.projectId)) continue;
      let changed = false;
      if (row.kind === CheckKind.NAMES && row.fingerprint !== null) {
        fingerprint ??= catalogFingerprint();
        changed = row.fingerprint !== fingerprint;
      }
      if (changed || !row.nextRunAt || row.nextRunAt <= time) enqueue(row.projectId, row.kind);
    }
    /** All that is due waits by now. A check started by hand before a restart does not. */
    order.keepChecks(new Set(queue.map(({ key }) => key)));
  }

  function safeTick(): void {
    try {
      tick();
    } catch (error) {
      log.error("Scheduler tick failed", { error });
    }
  }

  function configure(projectId: string, kind: CheckKind, { enabled, intervalMinutes }: CheckSettings): void {
    const row = stored(projectId, kind);
    const switchedOn = enabled && !row.enabled;
    const planned = row.lastRunAt ? new Date(row.lastRunAt.getTime() + intervalMinutes * 60_000) : null;
    save({ ...row, enabled, intervalMinutes, nextRunAt: switchedOn ? now() : planned });
  }

  function attempt<T>(projectId: string, work: () => T): Result<T> {
    try {
      const [error] = repository.find(projectId);
      if (error) return [error, null];
      return [null, work()];
    } catch (error) {
      return [categorizeServiceError(error, "Check"), null];
    }
  }

  return {
    configure: (projectId: string, kind: CheckKind, settings: CheckSettings): Result<Check> =>
      attempt(projectId, () => {
        configure(projectId, kind, settings);
        return check(projectId, kind);
      }),

    /** Switches the whole guard of a project on or off. */
    guard: (projectId: string, enabled: boolean): Result<Array<Check>> =>
      attempt(projectId, () =>
        CHECK_KINDS.map((kind) => {
          configure(projectId, kind, { enabled, intervalMinutes: stored(projectId, kind).intervalMinutes });
          return check(projectId, kind);
        })
      ),

    /** Resolves when nothing waits or runs. */
    async idle(): Promise<void> {
      /** What was added in this turn has no worker yet. */
      await Promise.resolve();
      while (working.size > 0) await Promise.all([...working.values()].map(({ done }) => done));
    },

    list(): Result<Array<Check>> {
      const [error, projects] = repository.list();
      if (error) return [error, null];
      try {
        return [null, projects.flatMap((project) => CHECK_KINDS.map((kind) => check(project.id, kind)))];
      } catch (listError) {
        return [categorizeServiceError(listError, "List checks"), null];
      }
    },

    /** What the guard does now, then what waits, in the order it is taken. */
    queue(): Result<Array<Check>> {
      try {
        const jobs = [...[...working.values()].map(({ job }) => job), ...waiting()];
        /** The project may be gone; its check is skipped when its turn comes. */
        return [
          null,
          jobs.flatMap(({ kind, projectId }) => (repository.find(projectId)[0] ? [] : [check(projectId, kind)]))
        ];
      } catch (error) {
        return [categorizeServiceError(error, "List the queue of checks"), null];
      }
    },

    runNow(projectId: string, kind: CheckKind): Result<Check> {
      if (stopped) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, i18next.t("errors:appClosing")), null];
      return attempt(projectId, () => {
        enqueue(projectId, kind);
        return check(projectId, kind);
      });
    },

    /** Overdue checks run once at the first tick, however many times they were missed. */
    start(): void {
      if (stopped) return;
      safeTick();
      /** Compared with the clock on every tick, because timers do not run while the Mac sleeps. */
      timer = setInterval(safeTick, TICK_MS);
      timer.unref();
    },

    /** No new check starts after this; `idle` waits for the ones under way. */
    stop(): void {
      stopped = true;
      clearInterval(timer);
      queue.length = 0;
    },

    tick
  };
}
