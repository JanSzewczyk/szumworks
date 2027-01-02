import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import type { HoldReason } from "@szumworks/shared/factory";
import { FolderState, LineKind, type Project } from "@szumworks/shared/project";
import type { RoutineKind } from "@szumworks/shared/routine";
import {
  type AnswerInput,
  CiState,
  type DecisionInput,
  DecisionKind,
  FailureCode,
  type FileChange,
  isRunOpen,
  makesChange,
  type Run,
  type RunDetails,
  RunFlow,
  RunStatus,
  RunStepKind,
  RunStepStatus,
  type RunSummary,
  type RunTask
} from "@szumworks/shared/run";
import { categorizeServiceError, type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import { type Task, TaskPriority, TaskState } from "@szumworks/shared/task";
import i18next from "i18next";
import { PullState } from "#adapters/code-host";
import { gateSteps } from "#catalog/gate";
import { git, resolveBranch } from "#catalog/git";
import { holdError, isPublishing, limitReached, startOfDay } from "#engine/admission";
import { agentEnv, emptyConfigDir } from "#engine/environment";
import { nextStep } from "#engine/flow";
import { emptyConfig, type Team } from "#engine/members";
import { lastOf, type NewRun, type RunRow, type StepRow, toStep } from "#engine/repository";
import { createStepRunner, type StepEnd, type StepOptions } from "#engine/steps";
import { openWorktree, parsePatch, readPatch, removeWorktree, worktreeFolder } from "#engine/worktree";
import type { FactorySettings } from "#foreman/settings";
import { repositorySlug } from "#scheduler/github";

const log = getLogger(["app", "engine"]);

/** How often waiting runs and open pull requests are looked at. */
const TICK_MS = 60_000;

const PREFLIGHT_MS = 60_000;

const PATCH_FILE = "change.patch";

/** Where the run's task stands on the board. */
const TASK_STATES: Record<RunStatus, TaskState> = {
  [RunStatus.BLOCKED]: TaskState.BLOCKED,
  [RunStatus.CLOSED]: TaskState.IDEA,
  [RunStatus.DISCARDED]: TaskState.IDEA,
  [RunStatus.MERGED]: TaskState.DONE,
  [RunStatus.PUBLISHED]: TaskState.REVIEW,
  /** The card of an earlier change that turned out to need nothing any more. */
  [RunStatus.REPORTED]: TaskState.DONE,
  [RunStatus.RUNNING]: TaskState.DOING,
  [RunStatus.STOPPED]: TaskState.BLOCKED,
  [RunStatus.WAITING_ANSWER]: TaskState.DOING,
  [RunStatus.WAITING_DECISION]: TaskState.REVIEW,
  [RunStatus.WAITING_GITHUB]: TaskState.DOING,
  [RunStatus.WAITING_LIMIT]: TaskState.DOING,
  [RunStatus.WAITING_SLOT]: TaskState.DOING
};

const STOPPABLE = new Set<RunStatus>([
  RunStatus.RUNNING,
  RunStatus.WAITING_ANSWER,
  RunStatus.WAITING_GITHUB,
  RunStatus.WAITING_LIMIT,
  RunStatus.WAITING_SLOT
]);

/** Paused in the middle of a step, so the run has kept its place among the ones under way. */
const KEEPS_PLACE = new Set<RunStatus>([RunStatus.WAITING_ANSWER, RunStatus.WAITING_GITHUB, RunStatus.WAITING_LIMIT]);

const RETRYABLE = new Set<RunStatus>([
  RunStatus.BLOCKED,
  RunStatus.STOPPED,
  RunStatus.WAITING_GITHUB,
  RunStatus.WAITING_LIMIT
]);

const DISCARDABLE = new Set<RunStatus>([RunStatus.BLOCKED, RunStatus.STOPPED, RunStatus.WAITING_DECISION]);

export type EngineOptions = StepOptions & { factory: Pick<FactorySettings, "limits">; tickMs?: number };

export type StartOptions = {
  /**
   * Whether the switches still allow it, asked once more at the moment of starting. The user's own start has none:
   * a click is a decision, and only the limits hold for it.
   */
  guard?(project: Project): HoldReason | null;
};

type Order = {
  flow: RunFlow;
  modulePath: string | null;
  project: Project;
  task: RunTask;
  taskId: string;
  /** What must still be true when the run is created; looked at in the same transaction. */
  recheck(project: Project): ServiceError | null;
  onCreated?(run: RunRow): void;
};

export type Engine = ReturnType<typeof createEngine>;

function refusal(message: string, code: ServiceErrorCode = ServiceErrorCode.VALIDATION): [ServiceError, null] {
  return [new ServiceError(code, message), null];
}

/** What a run of a routine is called, and for a change what it has to meet. */
function routineTask(kind: RoutineKind, memberId: string | null): RunTask {
  const isChange = makesChange(kind);
  return {
    criteria: isChange
      ? [
          i18next.t("routine:dependencies.criteria.updated"),
          i18next.t("routine:dependencies.criteria.majors"),
          i18next.t("routine:dependencies.criteria.behaviour")
        ]
      : [],
    description: "",
    line: LineKind.MAINTENANCE,
    localOnly: false,
    memberId,
    title: i18next.t(`routine:titles.${kind}`)
  };
}

/** Whether the last gate is green on exactly the commit that would be published. */
function isGateGreen(run: RunRow, steps: ReadonlyArray<StepRow>): boolean {
  const gate = lastOf(steps, RunStepKind.GATE);
  return gate?.status === RunStepStatus.PASSED && gate.endCommit === run.headCommit;
}

/**
 * Runs tasks from the button to the merged pull request. Everything it knows is in the database: a run goes on
 * after a restart from its last finished step, and two servers never share a run because they never share a port.
 */
export function createEngine(options: EngineOptions) {
  const { agents, codeHost, dataDir, factory, projects, routines, runs, tasks } = options;
  const { transcriptsDir, worktreesDir } = options;
  const { now = () => new Date(), tickMs = TICK_MS } = options;
  const steps = createStepRunner(options);
  const active = new Map<string, { controller: AbortController; finished: Promise<void> }>();
  const starting = new Set<string>();
  let isClosing = false;
  let timer: NodeJS.Timeout | undefined;
  let ticking: Promise<void> | null = null;

  function setStatus(run: RunRow, status: RunStatus, values: Partial<RunRow> = {}): RunRow {
    const saved = runs.update(run.id, { failure: null, resumeAt: null, ...values, status });
    tasks.move(run.taskId, TASK_STATES[status]);
    if (run.status !== status) log.info("Run status changed", { runId: run.id, status });
    return saved;
  }

  function closeStep(run: RunRow, step: StepRow, end: StepEnd, startedAt: number): void {
    const time = { durationMs: (step.durationMs ?? 0) + (Date.now() - startedAt), finishedAt: now() };
    if (end.kind === "interrupted") {
      runs.updateStep(step.id, { ...time, status: RunStepStatus.INTERRUPTED });
      return;
    }
    const values = { failure: null, ...end.values, ...time };
    if (end.kind === "blocked") {
      runs.updateStep(step.id, { ...values, failure: end.failure, status: RunStepStatus.FAILED });
      setStatus(run, RunStatus.BLOCKED, { failure: end.failure });
    } else if (end.kind === "waiting") {
      runs.updateStep(step.id, { ...values, status: RunStepStatus.WAITING });
      setStatus(run, end.status, { resumeAt: end.resumeAt ?? null });
    } else {
      const status = { failed: RunStepStatus.FAILED, passed: RunStepStatus.PASSED, skipped: RunStepStatus.SKIPPED };
      runs.updateStep(step.id, { ...values, status: status[end.kind] });
    }
  }

  /** Opens the next step, or goes on with the one that was waiting. */
  function openStep(run: RunRow, history: Array<StepRow>): { step: StepRow; isContinued: boolean } | null {
    const last = history.at(-1);
    if (last?.status === RunStepStatus.WAITING) {
      runs.updateStep(last.id, { status: RunStepStatus.RUNNING });
      /** As it was saved: when it paused tells an answer from a renewed limit. */
      return { isContinued: true, step: last };
    }
    const planned = nextStep(history, { flow: run.flow, maxFixRounds: factory.limits().maxFixRounds });
    if (!planned) return null;
    const { kind, round } = planned;
    const status = kind === RunStepKind.DECISION ? RunStepStatus.WAITING : RunStepStatus.RUNNING;
    return {
      isContinued: false,
      step: runs.addStep({ kind, round, runId: run.id, startCommit: run.headCommit, status })
    };
  }

  /** A routine has no card until it has a change for the user to look at. */
  function showChange({ flow, id, projectId, task, taskId }: RunRow, history: ReadonlyArray<StepRow>): void {
    if (flow === RunFlow.TASK || !makesChange(flow) || tasks.find(taskId)) return;
    const build = history.findLast((step) => step.kind === RunStepKind.BUILD && step.changedFiles.length > 0);
    if (build?.status !== RunStepStatus.PASSED) return;
    routines.addChange({ id, projectId, taskId }, flow, {
      criteria: task.criteria,
      description: build.result?.notes ?? "",
      line: task.line,
      localOnly: task.localOnly,
      memberId: null,
      modulePaths: [],
      priority: TaskPriority.MEDIUM,
      projectId,
      state: TASK_STATES[RunStatus.RUNNING],
      title: task.title
    });
  }

  async function drive(runId: string, signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      let run = runs.find(runId);
      if (run?.status !== RunStatus.RUNNING) return;
      const history = runs.steps(runId);
      /** The steps are the truth: a crash may have come between saving a step and saving the run. */
      const head = history.findLast((step) => step.endCommit !== null)?.endCommit;
      if (head && head !== run.headCommit) run = runs.update(runId, { headCommit: head });
      showChange(run, history);
      const opened = openStep(run, history);
      if (!opened) {
        await finish(run, RunStatus.REPORTED);
        return;
      }
      const { isContinued, step } = opened;
      if (step.kind === RunStepKind.DECISION) {
        setStatus(run, RunStatus.WAITING_DECISION);
        return;
      }

      const startedAt = Date.now();
      let end: StepEnd;
      try {
        end = await steps.perform({
          history: history.filter((item) => item.id !== step.id),
          isContinued,
          run,
          signal,
          step
        });
      } catch (error) {
        log.error("Run step failed", { error, kind: step.kind, runId });
        const detail = error instanceof Error ? error.message : String(error);
        end = { failure: { code: FailureCode.INTERNAL, detail }, kind: "blocked" };
      }
      if (signal.aborted && end.kind !== "passed") end = { kind: "interrupted" };
      closeStep(run, step, end, startedAt);
      log.info("Run step finished", { end: end.kind, kind: step.kind, round: step.round, runId });
      if (end.kind === "blocked" || end.kind === "waiting" || end.kind === "interrupted") return;
    }
  }

  function launch(runId: string): void {
    if (isClosing || active.has(runId)) return;
    const controller = new AbortController();
    const entry = { controller, finished: Promise.resolve() };
    active.set(runId, entry);
    entry.finished = drive(runId, controller.signal)
      .catch((error: unknown) => log.error("Run failed", { error, runId }))
      .finally(() => {
        active.delete(runId);
        promote();
      });
  }

  /** What stands in the way of work, from what the database says at this moment. */
  function holdOf(request: { projectId: string; flow: RunFlow; runId?: string }): HoldReason | null {
    const spentUsd = runs.spentSince(startOfDay(now()));
    return limitReached(request, { limits: factory.limits(), open: runs.open(), spentUsd });
  }

  function hasRoom({ flow, id, projectId, status }: RunRow): boolean {
    const last = runs.steps(id).at(-1);
    const lastStep = last ? { kind: last.kind, status: last.status } : null;
    return KEEPS_PLACE.has(status) || isPublishing({ lastStep }) || !holdOf({ flow, projectId, runId: id });
  }

  /** Goes on at once, or as soon as the limits leave room. Looking and taking the place are one transaction. */
  function goOn(run: RunRow): Run {
    const saved = runs.transaction(() => {
      if (hasRoom(run)) return setStatus(run, RunStatus.RUNNING);
      return run.status === RunStatus.WAITING_SLOT ? run : setStatus(run, RunStatus.WAITING_SLOT);
    });
    if (saved.status === RunStatus.RUNNING) launch(run.id);
    return runs.toRun(saved);
  }

  /** Gives free places to the runs that wait for them, the oldest first. */
  function promote(): void {
    if (isClosing) return;
    const waiting = runs.withStatus([RunStatus.WAITING_SLOT]);
    for (const run of waiting.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) goOn(run);
  }

  function open(runId: string, allowed: ReadonlySet<RunStatus>): Result<RunRow> {
    const run = runs.find(runId);
    if (!run) return refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
    if (!allowed.has(run.status)) return refusal(i18next.t("errors:runCannot"), ServiceErrorCode.ALREADY_EXISTS);
    return [null, run];
  }

  async function patchOf(run: RunRow): Promise<string> {
    const file = path.join(transcriptsDir, run.id, PATCH_FILE);
    if (existsSync(file)) return readFileSync(file, "utf8");
    const [projectError, project] = projects.find(run.projectId);
    if (projectError) return "";
    const [treeError, tree] = await openWorktree(project.path, worktreeFolder(worktreesDir, run.id));
    if (treeError) return "";
    const [patchError, patch] = await readPatch(tree, run.baseCommit, run.headCommit);
    return patchError ? "" : patch;
  }

  /** Keeps the change as a file, because its commits go with the checkout and the branch. */
  async function finish(run: RunRow, status: RunStatus): Promise<RunRow> {
    const patch = await patchOf(run);
    const folder = path.join(transcriptsDir, run.id);
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(path.join(folder, PATCH_FILE), patch, { mode: 0o600 });
    const last = runs.steps(run.id).at(-1);
    if (last?.status === RunStepStatus.WAITING) {
      const isDone = status === RunStatus.MERGED;
      runs.updateStep(last.id, {
        finishedAt: now(),
        status: isDone ? RunStepStatus.PASSED : RunStepStatus.INTERRUPTED
      });
    }
    const saved = setStatus(run, status, { finishedAt: now() });
    const [, project] = projects.find(run.projectId);
    if (project) await removeWorktree(project.path, worktreeFolder(worktreesDir, run.id), run.branch);
    promote();
    return saved;
  }

  /** Follows a pull request, also when the user merges or closes it on GitHub. */
  async function follow(run: RunRow): Promise<void> {
    if (!run.prUrl) return;
    const [error, pull] = await codeHost.pullRequest(run.prUrl);
    if (error) {
      log.debug("Read pull request failed", { error, runId: run.id });
      return;
    }
    /** The user may have decided while GitHub was answering. */
    const current = runs.find(run.id);
    if (current?.status !== RunStatus.PUBLISHED) return;
    if (pull.state === PullState.OPEN) {
      if (pull.ci !== current.ci) runs.update(run.id, { ci: pull.ci });
      return;
    }
    await finish(current, pull.state === PullState.MERGED ? RunStatus.MERGED : RunStatus.CLOSED);
  }

  async function look(): Promise<void> {
    for (const run of runs.withStatus([RunStatus.WAITING_LIMIT, RunStatus.WAITING_GITHUB])) {
      if (run.resumeAt && run.resumeAt <= now()) goOn(run);
    }
    for (const run of runs.withStatus([RunStatus.PUBLISHED])) await follow(run);
    promote();
  }

  function tick(): Promise<void> {
    ticking ??= look()
      .catch((error: unknown) => log.error("Look at waiting runs failed", { error }))
      .finally(() => {
        ticking = null;
      });
    return ticking;
  }

  function projectRefusal(project: Project, flow: RunFlow, line: LineKind): string | null {
    const isChange = makesChange(flow);
    const needsGithub = isChange || flow === RunFlow.REPOSITORY || flow === RunFlow.TRIAGE;
    if (!project.enabled) return i18next.t("errors:projectDisabled");
    if (isChange && project.lines[line].level < 1) return i18next.t("errors:lineOnlyReports");
    if (project.folderState !== FolderState.OK) return i18next.t("errors:noFolderAt", { folder: project.path });
    if (needsGithub && !repositorySlug(project.remoteUrl)) return i18next.t("errors:noGithubRepository");
    return isChange && gateSteps(project).length === 0 ? i18next.t("errors:noGateCommand") : null;
  }

  function taskRefusal(task: Task): string | null {
    if (task.state !== TaskState.READY) return i18next.t("errors:taskNotReady");
    return task.modulePaths.length > 1 ? i18next.t("errors:oneModule") : null;
  }

  async function missingPlugins({ plugins }: Pick<Team, "plugins">, project: Project): Promise<Result<true>> {
    try {
      const names = await agents.missingPlugins({
        cwd: dataDir,
        env: agentEnv(process.env, project.env, emptyConfigDir(dataDir)),
        plugins,
        signal: AbortSignal.timeout(PREFLIGHT_MS)
      });
      return names.length > 0
        ? refusal(i18next.t("errors:pluginsNotLoaded", { plugins: names.join(", ") }))
        : [null, true];
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return refusal(i18next.t("errors:claudeSilent", { reason }), ServiceErrorCode.UNAVAILABLE);
    }
  }

  /** Who would do it. The server audits a repository by itself. */
  function crewFor({ flow, modulePath, project, task: { memberId } }: Order): Result<Pick<Team, "config" | "plugins">> {
    if (flow === RunFlow.REPOSITORY) return [null, { config: emptyConfig(agents.version), plugins: [] }];
    return makesChange(flow) || flow === RunFlow.TASK
      ? steps.teamFor(project, { flow, memberId, modulePath })
      : steps.reporterFor(project, flow, memberId);
  }

  function refusalOf({ flow, project: { id }, recheck, task }: Order): ServiceError | null {
    const [projectError, project] = projects.find(id);
    if (projectError) return projectError;
    const refused = projectRefusal(project, flow, task.line);
    if (refused) return new ServiceError(ServiceErrorCode.VALIDATION, refused);
    const rejected = recheck(project);
    if (rejected) return rejected;
    const reason = holdOf({ flow, projectId: id });
    return reason ? holdError(reason, factory.limits()) : null;
  }

  /**
   * The only way a run begins. Everything is checked twice: first to answer quickly and not to start Claude Code
   * for nothing, then again in the transaction that creates the run, because the preflight takes up to a minute
   * and anything may have changed in it.
   */
  async function begin(order: Order): Promise<Result<Run>> {
    const { flow, modulePath, onCreated, project, task, taskId } = order;
    const refused = refusalOf(order);
    if (refused) return [refused, null];
    const [crewError, crew] = crewFor(order);
    if (crewError) return [crewError, null];
    const [branchError, revision] = await resolveBranch(project.path, project.mainBranch);
    if (branchError) return [branchError, null];
    const [pluginError] = flow === RunFlow.REPOSITORY ? [null] : await missingPlugins(crew, project);
    if (pluginError) return [pluginError, null];

    const values: NewRun = {
      baseCommit: revision.commit,
      baseRef: revision.ref,
      configVersionId: runs.saveConfig(crew.config),
      flow,
      modulePath,
      projectId: project.id,
      projectName: project.name,
      task,
      taskId
    };
    const [startError, run] = runs.transaction((): Result<RunRow> => {
      if (isClosing) return refusal(i18next.t("errors:appClosing"), ServiceErrorCode.UNAVAILABLE);
      const late = refusalOf(order);
      if (late) return [late, null];
      const created = runs.create({ ...values, status: RunStatus.RUNNING });
      onCreated?.(created);
      return [null, setStatus(created, RunStatus.RUNNING)];
    });
    if (startError) return [startError, null];
    log.info("Run started", { flow, projectId: project.id, runId: run.id });
    launch(run.id);
    return [null, runs.toRun(run)];
  }

  function guarded(project: Project, { guard }: StartOptions): ServiceError | null {
    const reason = guard?.(project);
    return reason ? holdError(reason, factory.limits()) : null;
  }

  function orderFor(task: Task, project: Project, startOptions: StartOptions): Order {
    const { criteria, description, line, localOnly, memberId, title } = task;
    return {
      flow: RunFlow.TASK,
      modulePath: task.modulePaths[0] ?? null,
      project,
      recheck(current) {
        const latest = tasks.find(task.id);
        if (!latest) return new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTask"));
        const refused = taskRefusal(latest);
        if (refused) return new ServiceError(ServiceErrorCode.VALIDATION, refused);
        if (latest.updatedAt !== task.updatedAt) {
          return new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:taskChangedAtStart"));
        }
        return guarded(current, startOptions);
      },
      task: { criteria, description, line, localOnly, memberId, title },
      taskId: task.id
    };
  }

  /** One start of a thing at a time; the second click is refused instead of waiting for the first. */
  async function exclusively(key: string, work: () => Promise<Result<Run>>): Promise<Result<Run>> {
    if (starting.has(key)) return refusal(i18next.t("errors:taskHasRun"), ServiceErrorCode.ALREADY_EXISTS);
    starting.add(key);
    try {
      return await work();
    } catch (error) {
      return [categorizeServiceError(error, "Start run"), null];
    } finally {
      starting.delete(key);
    }
  }

  return {
    answer(runId: string, { answer, questionId }: AnswerInput): Result<Run> {
      const [error, run] = open(runId, new Set([RunStatus.WAITING_ANSWER]));
      if (error) return [error, null];
      if (!runs.answer(runId, questionId, answer)) {
        return refusal(i18next.t("errors:questionAnswered"), ServiceErrorCode.ALREADY_EXISTS);
      }
      return [null, goOn(run)];
    },

    /** Leaves the runs as they are, so the next start goes on with them. */
    async close(): Promise<void> {
      isClosing = true;
      clearInterval(timer);
      const running = [...active.values()];
      for (const { controller } of running) controller.abort();
      await Promise.all(running.map(({ finished }) => finished));
      await ticking;
    },

    async decide(runId: string, { kind, openedAt, reason }: DecisionInput): Promise<Result<Run>> {
      const allowed = {
        [DecisionKind.APPROVE]: new Set<RunStatus>([RunStatus.WAITING_DECISION]),
        [DecisionKind.DISCARD]: DISCARDABLE,
        /** After publishing too: CI can find what the gate did not. */
        [DecisionKind.SEND_BACK]: new Set<RunStatus>([RunStatus.WAITING_DECISION, RunStatus.PUBLISHED])
      };
      const [error, run] = open(runId, allowed[kind]);
      if (error) return [error, null];
      const history = runs.steps(runId);
      const last = history.at(-1);
      if (kind === DecisionKind.APPROVE && !isGateGreen(run, history)) {
        return refusal(i18next.t("errors:gateNotGreen"));
      }
      const time = now().getTime();
      const readyAt = (last?.finishedAt ?? last?.startedAt ?? now()).getTime();
      const reviewMs = Math.max(0, time - Math.max(readyAt, Date.parse(openedAt)));
      runs.addDecision(runId, { kind, reason, reviewMs, waitingMs: Math.max(0, time - readyAt) });
      if (kind === DecisionKind.DISCARD) return [null, runs.toRun(await finish(run, RunStatus.DISCARDED))];

      let step = last;
      if (last?.kind === RunStepKind.PUBLISH) {
        runs.updateStep(last.id, { finishedAt: now(), status: RunStepStatus.PASSED });
        const { headCommit: startCommit } = run;
        const status = RunStepStatus.WAITING;
        step = runs.addStep({ kind: RunStepKind.DECISION, round: last.round, runId, startCommit, status });
      }
      if (step) {
        const status = kind === DecisionKind.APPROVE ? RunStepStatus.PASSED : RunStepStatus.FAILED;
        runs.updateStep(step.id, { finishedAt: now(), status });
      }
      return [null, goOn(run)];
    },

    details(runId: string): Result<RunDetails> {
      const run = runs.find(runId);
      if (!run) return refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
      const history = runs.steps(runId);
      const [, project] = projects.find(run.projectId);
      return [
        null,
        {
          canApprove: run.status === RunStatus.WAITING_DECISION && isGateGreen(run, history),
          cards: routines.cardsOf(runId),
          decisions: runs.decisions(runId),
          hold:
            run.status === RunStatus.WAITING_SLOT
              ? holdOf({ flow: run.flow, projectId: run.projectId, runId: run.id })
              : null,
          notes: runs.notes(runId),
          questions: runs.questions(runId),
          repository: project ? repositorySlug(project.remoteUrl) : null,
          run: runs.toRun(run),
          steps: history.map(toStep)
        }
      ];
    },

    async diff(runId: string): Promise<Result<Array<FileChange>>> {
      const run = runs.find(runId);
      if (!run) return refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
      return [null, parsePatch(await patchOf(run))];
    },

    /** What keeps the work from starting now, or nothing. */
    holdOf,

    /** Resolves when the run has nothing more to do by itself. */
    async idle(runId: string): Promise<void> {
      while (active.has(runId)) await active.get(runId)?.finished;
    },

    list(): Result<Array<RunSummary>> {
      try {
        return [null, runs.list()];
      } catch (error) {
        return [categorizeServiceError(error, "List runs"), null];
      }
    },

    async merge(runId: string): Promise<Result<Run>> {
      const [error, run] = open(runId, new Set([RunStatus.PUBLISHED]));
      if (error) return [error, null];
      const [, project] = projects.find(run.projectId);
      const repository = repositorySlug(project?.remoteUrl ?? null);
      if (!(repository && run.prUrl && run.publishedCommit)) return refusal(i18next.t("errors:noGithubRepository"));
      /** Asked now, because what the page shows may be a minute old. */
      const [pullError, pull] = await codeHost.pullRequest(run.prUrl);
      if (pullError) return [pullError, null];
      if (pull.ci !== CiState.PASSED && pull.ci !== CiState.NONE) return refusal(i18next.t("errors:ciNotGreen"));
      if (pull.state === PullState.OPEN) {
        const [mergeError] = await codeHost.merge(repository, run.prUrl, run.publishedCommit);
        if (mergeError) return [mergeError, null];
      }
      const current = runs.find(runId);
      if (current?.status !== RunStatus.PUBLISHED) return refusal(i18next.t("errors:runCannot"));
      const publishedAt = runs.steps(runId).at(-1)?.finishedAt ?? now();
      const waitingMs = Math.max(0, now().getTime() - publishedAt.getTime());
      runs.addDecision(runId, { kind: DecisionKind.MERGE, reason: "", reviewMs: 0, waitingMs });
      const merged = await finish(runs.update(runId, { ci: pull.ci }), RunStatus.MERGED);
      await codeHost.deleteBranch(repository, run.branch);
      if (project) await git(project.path, ["branch", "--delete", "--remotes", `origin/${run.branch}`]);
      return [null, runs.toRun(merged)];
    },

    /** Goes on with the runs a previous server left. Call once, when no other server uses the data folder. */
    async recover(): Promise<void> {
      runs.interruptRunningSteps();
      for (const name of existsSync(worktreesDir) ? readdirSync(worktreesDir) : []) {
        if (!name.startsWith("run-")) continue;
        const run = runs.find(name.slice("run-".length));
        const [, project] = run ? projects.find(run.projectId) : [null, null];
        if (run && project && !isRunOpen(run.status)) {
          await removeWorktree(project.path, path.join(worktreesDir, name), run.branch);
        }
      }
      for (const run of runs.withStatus([RunStatus.RUNNING])) launch(run.id);
      timer = setInterval(() => void tick(), tickMs);
      timer.unref();
      void tick();
    },

    retry(runId: string): Result<Run> {
      const [error, run] = open(runId, RETRYABLE);
      return error ? [error, null] : [null, goOn(run)];
    },

    async start(taskId: string, startOptions: StartOptions = {}): Promise<Result<Run>> {
      const task = tasks.find(taskId);
      if (!task) return refusal(i18next.t("errors:noTask"), ServiceErrorCode.NOT_FOUND);
      const [projectError, project] = projects.find(task.projectId);
      if (projectError) return [projectError, null];
      if (tasks.hasRun(taskId)) return refusal(i18next.t("errors:taskHasRun"), ServiceErrorCode.ALREADY_EXISTS);
      return exclusively(taskId, () => begin(orderFor(task, project, startOptions)));
    },

    /** Starts the work of a routine. `onCreated` runs in the transaction that creates the run. */
    async startRoutine(
      {
        kind,
        memberId,
        onCreated,
        projectId
      }: {
        kind: RoutineKind;
        memberId: string | null;
        onCreated(run: RunRow): void;
        projectId: string;
      },
      startOptions: StartOptions = {}
    ): Promise<Result<Run>> {
      const [projectError, project] = projects.find(projectId);
      if (projectError) return [projectError, null];
      /** An update that was not merged goes on using its card, so the board never holds two of them. */
      const taskId = (makesChange(kind) ? routines.changeCard(projectId, kind) : null) ?? randomUUID();
      return exclusively(`${projectId}:${kind}`, () =>
        begin({
          flow: kind,
          modulePath: null,
          onCreated,
          project,
          recheck: (current) =>
            routines.hasOpenRun(projectId, kind) || tasks.hasRun(taskId)
              ? new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:routineHasRun"))
              : guarded(current, startOptions),
          task: routineTask(kind, memberId),
          taskId
        })
      );
    },

    async stop(runId: string): Promise<Result<Run>> {
      const [error, run] = open(runId, STOPPABLE);
      if (error) return [error, null];
      const entry = active.get(runId);
      entry?.controller.abort();
      await entry?.finished;
      const current = runs.find(runId) ?? run;
      /** It reached a place where nothing runs before it heard the stop. */
      if (!STOPPABLE.has(current.status)) return [null, runs.toRun(current)];
      const last = runs.steps(runId).at(-1);
      if (last?.status === RunStepStatus.WAITING) {
        runs.updateStep(last.id, { finishedAt: now(), status: RunStepStatus.INTERRUPTED });
      }
      return [null, runs.toRun(setStatus(current, RunStatus.STOPPED))];
    },

    subscribe: runs.subscribe,

    tick
  };
}
