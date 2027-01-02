import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type { Check } from "@szumworks/shared/schemas/check";
import type { FactoryState, WaitingTask } from "@szumworks/shared/schemas/factory";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { WorkItem } from "@szumworks/shared/schemas/work";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunStatus } from "@szumworks/shared/types/run";
import { WorkAgent, WorkKind, WorkState } from "@szumworks/shared/types/work";
import { isCheckWorking, plannedChecks } from "@szumworks/shared/utils/check";
import { isOnHold } from "@szumworks/shared/utils/factory";
import { isRoutine } from "@szumworks/shared/utils/routine";
import i18next from "i18next";

import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { Engine } from "#engine/engine";
import type { Foreman } from "#foreman/foreman";
import type { RoutineRepository } from "#foreman/repository";
import type { Scheduler } from "#scheduler/scheduler";

/** More would push the work of today off the page. */
const PLANNED_SHOWN = 5;

const NOTHING_YET = {
  checkKind: null,
  detail: "",
  isPinned: false,
  plannedAt: null,
  priority: null,
  reason: null,
  runId: null,
  runStatus: null,
  startedAt: null,
  step: null,
  taskId: null
} as const;

export type WorkService = ReturnType<typeof createWork>;

/**
 * The work of both built-in agents in one list, so that its order is settled in one place. It only reads them:
 * neither may depend on it.
 */
export function createWork({
  engine,
  foreman,
  projects,
  routines,
  scheduler,
  tasks
}: {
  engine: Pick<Engine, "holdOf" | "list">;
  foreman: Pick<Foreman, "state">;
  projects: Pick<CatalogRepository, "list">;
  routines: Pick<RoutineRepository, "due">;
  scheduler: Pick<Scheduler, "list" | "queue">;
  tasks: Pick<TaskRepository, "find">;
}) {
  function ofCheck(check: Check, state: WorkState): WorkItem {
    const { kind, nextRunAt, projectId, runningSince, taskId } = check;
    return {
      ...NOTHING_YET,
      agent: WorkAgent.GUARD,
      checkKind: kind,
      key: `check:${projectId}:${kind}`,
      kind: WorkKind.CHECK,
      plannedAt: state === WorkState.PLANNED ? nextRunAt : null,
      priority: CHECK_PRIORITIES[kind],
      projectId,
      startedAt: runningSince,
      state,
      taskId,
      title: i18next.t(`checks:titles.${kind}`)
    };
  }

  /** A run has a key of its own: its routine may be due again before it has ended. */
  function ofRun({ createdAt, currentStep, flow, id, projectId, status, task, taskId }: RunSummary): WorkItem {
    const card = tasks.find(taskId);
    const isWaiting = status === RunStatus.WAITING_SLOT;
    return {
      ...NOTHING_YET,
      agent: WorkAgent.FOREMAN,
      key: `run:${id}`,
      kind: isRoutine(flow) ? WorkKind.ROUTINE : WorkKind.TASK,
      priority: isRoutine(flow) ? null : (card?.priority ?? null),
      projectId,
      /** It goes on by itself whatever the reason, and whether or not the factory is on. */
      reason: isWaiting ? engine.holdOf({ flow, projectId, runId: id }) : null,
      runId: id,
      runStatus: status,
      startedAt: isWaiting ? null : (currentStep?.startedAt ?? createdAt),
      state: isWaiting ? WorkState.QUEUED : WorkState.WORKING,
      step: currentStep?.kind ?? null,
      taskId: card?.id ?? null,
      title: task.title
    };
  }

  function ofRoutine({ kind, message, projectId }: Routine, isFactoryOn: boolean): WorkItem {
    return {
      ...NOTHING_YET,
      agent: WorkAgent.FOREMAN,
      /** With the factory off it says nothing about now. */
      detail: isFactoryOn ? message : "",
      key: `routine:${projectId}:${kind}`,
      kind: WorkKind.ROUTINE,
      projectId,
      reason: isFactoryOn ? null : HoldReason.FACTORY_OFF,
      state: WorkState.QUEUED,
      title: i18next.t(`routine:titles.${kind}`)
    };
  }

  function ofTask({ detail, priority, projectId, reason, taskId, title }: WaitingTask): WorkItem {
    return {
      ...NOTHING_YET,
      agent: WorkAgent.FOREMAN,
      detail,
      key: `task:${taskId}`,
      kind: WorkKind.TASK,
      priority,
      projectId,
      reason,
      state: isOnHold(reason) ? WorkState.ON_HOLD : WorkState.QUEUED,
      taskId,
      title
    };
  }

  /** The runs under way and those that wait for room again, in the order they began. */
  function begun(runs: ReadonlyArray<RunSummary>, { activeRunIds }: FactoryState): Array<WorkItem> {
    const activeIds = new Set(activeRunIds);
    return runs
      .filter((run) => activeIds.has(run.id) || run.status === RunStatus.WAITING_SLOT)
      .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map(ofRun);
  }

  function list(): Result<Array<WorkItem>> {
    try {
      const [projectsError, allProjects] = projects.list();
      if (projectsError) return [projectsError, null];
      const [checksError, allChecks] = scheduler.list();
      if (checksError) return [checksError, null];
      const [queueError, queue] = scheduler.queue();
      if (queueError) return [queueError, null];
      const [factoryError, factory] = foreman.state();
      if (factoryError) return [factoryError, null];
      const [runsError, runs] = engine.list();
      if (runsError) return [runsError, null];

      /** In the order of the queue: what has begun, then the guard, the recurring work and the tasks. */
      const items = [
        ...begun(runs, factory),
        ...queue.map((check) => ofCheck(check, isCheckWorking(check) ? WorkState.WORKING : WorkState.QUEUED)),
        ...routines.due().map((routine) => ofRoutine(routine, factory.enabled)),
        ...factory.waiting.map(ofTask),
        ...plannedChecks(allProjects, allChecks)
          .slice(0, PLANNED_SHOWN)
          .map((check) => ofCheck(check, WorkState.PLANNED))
      ];
      const states = [WorkState.WORKING, WorkState.QUEUED, WorkState.ON_HOLD, WorkState.PLANNED];
      return [null, states.flatMap((state) => items.filter((item) => item.state === state))];
    } catch (error) {
      return [categorizeServiceError(error, "List work"), null];
    }
  }

  return { list };
}
