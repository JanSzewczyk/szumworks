import { getLogger } from "@logtape/logtape";
import { ROUTINE_ROLES } from "@szumworks/shared/constants/routine";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { FactoryState, Service, WaitingTask } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { Run } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunFlow } from "@szumworks/shared/types/flow";
import { type LineKind, ProjectStatus } from "@szumworks/shared/types/project";
import type { RoutineKind } from "@szumworks/shared/types/routine";
import { TaskPriority } from "@szumworks/shared/types/task";
import { makesChange } from "@szumworks/shared/utils/flow";
import { lineOfRoutine } from "@szumworks/shared/utils/routine";
import i18next from "i18next";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { Containers } from "#container/containers";
import { activeRuns, HoldError, startOfDay } from "#engine/admission";
import type { Engine, StartOptions } from "#engine/engine";
import type { RunRepository } from "#engine/repository";
import type { RoutineRepository } from "#foreman/repository";
import type { FactorySettings } from "#foreman/settings";
import { isHandedOut, routineKey, taskKey, type WorkOrder } from "#work/order";

const log = getLogger(["app", "foreman"]);

const TICK_MS = 60_000;

/** Work that was refused for another reason than a switch or a limit is not tried again every minute. */
const BACK_OFF_MS = 15 * 60_000;

/** Runs with a cost before a budget is suggested. */
const RUNS_FOR_BUDGET = 10;

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  [TaskPriority.HIGH]: 0,
  [TaskPriority.MEDIUM]: 1,
  [TaskPriority.LOW]: 2
};

/** Work the foreman may try to start. */
type Candidate = {
  key: string;
  /** What a refusal is about: when this changes, the work is tried again. */
  version: string;
  refused?(message: string): void;
  start(): Promise<Result<Run>>;
};

type Refused = { detail: string; until: number; version: string };

export type Foreman = ReturnType<typeof createForeman>;

/**
 * The member who hands out work: fixed rules, no model and no cost. It only chooses what to try next. Whether the
 * work may begin is the engine's decision, the same one that holds for the user's button.
 */
export function createForeman(options: {
  containers: Pick<Containers, "check" | "isNeeded" | "isReady">;
  engine: Engine;
  factory: FactorySettings;
  /** What the user wants to go first. */
  order: Pick<WorkOrder, "arrange" | "forgetGone" | "release">;
  projects: CatalogRepository;
  routines: RoutineRepository;
  runs: RunRepository;
  tasks: TaskRepository;
  /** Whether the member may be given the routine; the team repository knows. */
  memberFits(projectId: string, memberId: string, roles: ReadonlyArray<string>): boolean;
  now?(): Date;
  tickMs?: number;
}) {
  const { containers, engine, factory, memberFits, order, projects, routines, runs, tasks } = options;
  const { now = () => new Date(), tickMs = TICK_MS } = options;
  const refusals = new Map<string, Refused>();
  let timer: NodeJS.Timeout | undefined;
  let looking: Promise<void> | null = null;
  let stopped = false;

  /** The switches, from the widest to the narrowest. */
  function switchHold(project: Project, line: LineKind, flow: RunFlow): HoldReason | null {
    const { enabled, level } = project.lines[line];
    if (!factory.isEnabled()) return HoldReason.FACTORY_OFF;
    if (!project.enabled) return HoldReason.PROJECT_OFF;
    if (!enabled || (makesChange(flow) && level < 1)) return HoldReason.LINE_OFF;
    /** The triage only reads, and a red gate is one of the things it explains. */
    if (flow === RunFlow.TRIAGE) return null;
    return project.status === ProjectStatus.READY ? null : HoldReason.GATE_NOT_GREEN;
  }

  /** Work at night waits for Docker. It never goes on without the container it was meant for. */
  function containerHold(): HoldReason | null {
    return containers.isNeeded() && !containers.isReady() ? HoldReason.CONTAINER : null;
  }

  /** How the foreman starts something now. Both are settled together, so a change of the hour comes to neither. */
  function unattended(line: LineKind, flow: RunFlow): StartOptions {
    const isContained = containers.isNeeded();
    return {
      guard: (project) =>
        switchHold(project, line, flow) ?? (isContained && !containers.isReady() ? HoldReason.CONTAINER : null),
      isContained
    };
  }

  /** The Ready column in the automatic order: the highest priority, then the oldest. */
  function readyTasks(): Array<Task> {
    const [error, all] = tasks.list();
    if (error) throw error;
    return all
      .filter(isHandedOut)
      .sort(
        (a, b) =>
          PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || Date.parse(a.createdAt) - Date.parse(b.createdAt)
      );
  }

  function refusedRecently(key: string, version: string): Refused | null {
    const refused = refusals.get(key);
    if (refused && refused.version === version && refused.until > now().getTime()) return refused;
    refusals.delete(key);
    return null;
  }

  /** A limit or a switch is looked at again next time; anything else waits a while. */
  function remember(key: string, version: string, error: ServiceError): void {
    if (error instanceof HoldError) return;
    refusals.set(key, { detail: error.message, until: now().getTime() + BACK_OFF_MS, version });
    log.warn("Work refused", { error, key });
  }

  function startRoutine(
    { kind, memberId, projectId }: Pick<Routine, "kind" | "memberId" | "projectId">,
    isManual: boolean
  ): Promise<Result<Run>> {
    return engine.startRoutine(
      {
        kind,
        memberId,
        onCreated(run) {
          routines.started(projectId, kind, run.id);
          order.release(routineKey(projectId, kind));
        },
        projectId
      },
      isManual ? {} : unattended(lineOfRoutine(kind), kind)
    );
  }

  /**
   * What the user put in order first, then the automatic order. In that one routines go before tasks: they are rare,
   * and the Ready column could keep them waiting for ever.
   */
  function candidates(): Array<Candidate> {
    const recurring = routines.due().map((routine): Candidate => {
      const { kind, memberId, nextRunAt, projectId } = routine;
      return {
        key: routineKey(projectId, kind),
        refused: (message) => routines.postpone(projectId, kind, message),
        start: () => startRoutine(routine, false),
        version: `${memberId}:${nextRunAt}`
      };
    });
    const ready = readyTasks().map(
      ({ id, line, updatedAt }): Candidate => ({
        key: taskKey(id),
        start: () => engine.start(id, unattended(line, RunFlow.TASK)),
        version: updatedAt
      })
    );
    return [...recurring, ...ready];
  }

  /** Tries everything once. What cannot start does not hold up the work below it. */
  async function startWork(): Promise<void> {
    const tried = new Set<string>();
    let known = candidates();
    while (!stopped && factory.isEnabled()) {
      const next = order.arrange(known, ({ key }) => key).find(({ key }) => !tried.has(key));
      if (!next) return;
      const { key, version } = next;
      tried.add(key);
      if (refusedRecently(key, version)) continue;
      const [error] = await next.start();
      if (error) {
        remember(key, version, error);
        next.refused?.(error.message);
      }
      /** A limit answers at once. Anything else may have taken a minute, and the work may have changed in it. */
      if (!(error instanceof HoldError)) known = candidates();
    }
  }

  async function work(): Promise<void> {
    if (stopped || !factory.isEnabled()) return;
    if (containers.isNeeded()) await containers.check();
    await startWork();
  }

  function look(): Promise<void> {
    looking ??= work()
      .catch((error: unknown) => log.error("Look for work failed", { error }))
      .finally(() => {
        looking = null;
      });
    return looking;
  }

  function waiting(): Array<WaitingTask> {
    return order
      .arrange(readyTasks(), ({ id }) => taskKey(id))
      .flatMap((task): Array<WaitingTask> => {
        const [error, project] = projects.find(task.projectId);
        if (error) return [];
        const { id, priority, projectId, title } = task;
        const refused = refusedRecently(taskKey(id), task.updatedAt);
        const reason =
          switchHold(project, task.line, RunFlow.TASK) ??
          containerHold() ??
          engine.holdOfTask(task) ??
          (refused ? HoldReason.REFUSED : null);
        const detail = reason === HoldReason.REFUSED ? (refused?.detail ?? "") : "";
        return [{ detail, priority, projectId, reason, taskId: id, title }];
      });
  }

  /** The dearest day so far, rounded up: what the factory has already needed once. */
  function suggestedBudget(): number | null {
    const spent = runs.spentByDay((at) => startOfDay(at).toDateString());
    return spent.runs < RUNS_FOR_BUDGET ? null : Math.ceil(Math.max(...spent.days.values()));
  }

  function state(): Result<FactoryState> {
    try {
      return [
        null,
        {
          activeRunIds: activeRuns(runs.open()).map((run) => run.id),
          enabled: factory.isEnabled(),
          limits: factory.limits(),
          spentTodayUsd: runs.spentSince(startOfDay(now())),
          suggestedBudgetUsd: suggestedBudget(),
          waiting: waiting()
        }
      ];
    } catch (error) {
      return [categorizeServiceError(error, "Read factory"), null];
    }
  }

  function changed(): void {
    /** What was refused may be possible now. */
    refusals.clear();
    if (timer) void look();
  }

  function attempt<T>(projectId: string, operation: () => Result<T>): Result<T> {
    try {
      const [error] = projects.find(projectId);
      return error ? [error, null] : operation();
    } catch (error) {
      return [categorizeServiceError(error, "Routine"), null];
    }
  }

  return {
    configure: (projectId: string, kind: RoutineKind, settings: RoutineSettings): Result<Routine> =>
      attempt(projectId, () => {
        const { memberId } = settings;
        if (memberId !== null && !memberFits(projectId, memberId, ROUTINE_ROLES[kind])) {
          return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noRoutineMember")), null];
        }
        const saved = routines.configure(projectId, kind, settings);
        order.forgetGone();
        changed();
        return [null, saved];
      }),

    async idle(): Promise<void> {
      await looking;
    },

    listRoutines(): Result<Array<Routine>> {
      const [error, all] = projects.list();
      if (error) return [error, null];
      try {
        return [null, routines.list(all.map((project) => project.id))];
      } catch (listError) {
        return [categorizeServiceError(listError, "List routines"), null];
      }
    },

    look,

    /** The user's own start: the switches do not matter for it, the limits do. */
    async runNow(projectId: string, kind: RoutineKind): Promise<Result<Run>> {
      const [error, routine] = attempt(projectId, () => [null, routines.find(projectId, kind)]);
      return error ? [error, null] : startRoutine(routine, true);
    },

    saveLimits(limits: FactoryState["limits"]): Result<FactoryState> {
      const [error] = factory.saveLimits(limits);
      if (error) return [error, null];
      changed();
      return state();
    },

    /** Which project and lines it serves. The same switches as in the project's settings. */
    serve(projectId: string, service: Service): Result<Project> {
      const [error, project] = projects.serve(projectId, service);
      if (error) return [error, null];
      changed();
      return [null, project];
    },

    start(): void {
      if (stopped) return;
      timer = setInterval(() => void look(), tickMs);
      timer.unref();
      void look();
    },

    state,

    stop(): void {
      stopped = true;
      clearInterval(timer);
    },

    switchTo(enabled: boolean): Result<FactoryState> {
      const [error] = factory.switchTo(enabled);
      if (error) return [error, null];
      changed();
      return state();
    }
  };
}
