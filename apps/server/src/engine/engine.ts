import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { FlowPlan } from "@szumworks/shared/schemas/flow";
import type { Project } from "@szumworks/shared/schemas/project";
import type {
  AnswerInput,
  DecisionInput,
  FileChange,
  Run,
  RunDetails,
  RunSummary,
  RunTask
} from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunFlow, RunStepKind, StepActor } from "@szumworks/shared/types/flow";
import { FolderState, type LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import {
  CiState,
  DecisionKind,
  EvidenceKind,
  FailureCode,
  RunEventKind,
  RunStatus,
  RunStepStatus
} from "@szumworks/shared/types/run";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { flowStep, makesChange, stepsOf } from "@szumworks/shared/utils/flow";
import { gateSteps } from "@szumworks/shared/utils/gate-steps";
import { lineOfRoutine } from "@szumworks/shared/utils/routine";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import i18next from "i18next";
import { type PullRequest, PullState } from "#adapters/code-host";
import type { AutonomyService } from "#autonomy/autonomy";
import { git, resolveBranch } from "#catalog/git";
import { holdError, isIdea, isPublishing, limitReached, startOfDay } from "#engine/admission";
import { agentEnv, emptyConfigDir } from "#engine/environment";
import { evidenceNow, screenFile } from "#engine/evidence";
import { type FlowRules, nextSteps, type PlannedStep } from "#engine/flow";
import { emptyConfig, type Staff } from "#engine/members";
import { lastOf, type NewRun, type RunRow, type StepRow, toStep } from "#engine/repository";
import { createStepRunner, type StepEnd, type StepOptions } from "#engine/steps";
import { openWorktree, parsePatch, readPatch, removeWorktree, worktreeFolder } from "#engine/worktree";
import type { FlowRepository } from "#flows/repository";
import type { FactorySettings } from "#foreman/settings";
import { repositorySlug } from "#scheduler/github";
import { criteriaOf, DocumentName, withHeader } from "#specs/documents";
import { inOrder } from "#specs/plan-check";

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
  /** Goes on in its slices, and is done with the last of them. */
  [RunStatus.PLANNED]: TaskState.DOING,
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

/** What was missing for an automatic merge is looked at again after this time. */
const JUDGE_AGAIN_MS = 10 * 60_000;

export type EngineOptions = StepOptions & {
  /** Level 2. Without it every change waits for the user, as in the trials of an evaluation. */
  autonomy?: AutonomyService;
  factory: Pick<FactorySettings, "limits">;
  /** The flow a new run gets, or `null` for the built-in one. */
  flows: Pick<FlowRepository, "current">;
  tickMs?: number;
};

export type StartOptions = {
  /**
   * Whether the switches still allow it, asked once more at the moment of starting. The user's own start has none:
   * a click is a decision, and only the limits hold for it.
   */
  guard?(project: Project): HoldReason | null;
  /** Nobody is there to watch, so its commands run in containers from the first to the last. */
  isContained?: boolean;
};

type Order = {
  flow: RunFlow;
  isContained: boolean;
  modulePath: string | null;
  modulePaths: Array<string>;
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

function isRoutine(flow: RunFlow): flow is RoutineKind {
  return Object.values<RunFlow>(RoutineKind).includes(flow);
}

/** Which steps a task goes through. Everything a plan has cut out goes module by module, even when it is one. */
function flowOf({ kind, modulePaths }: Pick<Task, "kind" | "modulePaths">): RunFlow {
  if (kind === TaskKind.FEATURE) return RunFlow.FEATURE;
  return kind === TaskKind.SLICE || modulePaths.length > 1 ? RunFlow.MODULES : RunFlow.TASK;
}

function criteriaFor(kind: RoutineKind): Array<string> {
  const behaviour = i18next.t("routine:dependencies.criteria.behaviour");
  return kind === RoutineKind.DEV_TOOLS
    ? [i18next.t("routine:devTools.criteria.only"), i18next.t("routine:devTools.criteria.files"), behaviour]
    : [
        i18next.t("routine:dependencies.criteria.updated"),
        i18next.t("routine:dependencies.criteria.majors"),
        behaviour
      ];
}

/** What a run of a routine is called, and for a change what it has to meet. */
function routineTask(kind: RoutineKind, memberId: string | null): RunTask {
  const isChange = makesChange(kind);
  return {
    criteria: isChange ? criteriaFor(kind) : [],
    description: "",
    kind: TaskKind.TASK,
    line: lineOfRoutine(kind),
    localOnly: false,
    memberId,
    parentId: null,
    parts: [],
    title: i18next.t(`routine:titles.${kind}`)
  };
}

/** Whether the last gate is green on exactly the commit that would be published. */
function isGateGreen(run: RunRow, steps: ReadonlyArray<StepRow>): boolean {
  const gate = lastOf(steps, RunStepKind.GATE);
  return gate?.status === RunStepStatus.PASSED && gate.endCommit === run.headCommit;
}

/** What the user would be approving, which depends on the step that waits for them. */
function approvalRefusal(run: RunRow, steps: ReadonlyArray<StepRow>): string | null {
  const waiting = steps.at(-1)?.kind;
  if (waiting !== RunStepKind.SPEC_APPROVAL && waiting !== RunStepKind.PLAN_APPROVAL) {
    return isGateGreen(run, steps) ? null : i18next.t("errors:gateNotGreen");
  }
  const author = waiting === RunStepKind.SPEC_APPROVAL ? RunStepKind.SPECIFICATION : RunStepKind.PLAN;
  const isWhole = lastOf(steps, author)?.status === RunStepStatus.PASSED;
  return isWhole ? null : i18next.t("errors:documentNotReady");
}

/** The saved step a planned one goes on with. */
function waitingFor(
  steps: ReadonlyArray<StepRow>,
  { kind, modulePath, part, round }: PlannedStep
): StepRow | undefined {
  return steps.findLast(
    (step) =>
      step.status === RunStepStatus.WAITING &&
      step.kind === kind &&
      step.modulePath === modulePath &&
      step.part === part &&
      step.round === round
  );
}

/**
 * Runs tasks from the button to the merged pull request. Everything it knows is in the database: a run goes on
 * after a restart from its last finished step, and two servers never share a run because they never share a port.
 */
export function createEngine(options: EngineOptions) {
  const { agents, codeHost, dataDir, factory, projects, routines, runs, specs, tasks } = options;
  const { transcriptsDir, worktreesDir } = options;
  const { now = () => new Date(), tickMs = TICK_MS } = options;
  const steps = createStepRunner(options);
  const active = new Map<string, { controller: AbortController; finished: Promise<void> }>();
  const starting = new Set<string>();
  /** Changes the factory would merge if it could, with the reason it last gave. */
  const judged = new Map<string, { reason: string | null; until: number }>();
  /** Being merged at this moment; the user's button and the factory never do it together. */
  const merging = new Set<string>();
  let isClosing = false;
  let timer: NodeJS.Timeout | undefined;
  let ticking: Promise<void> | null = null;

  function setStatus(run: RunRow, status: RunStatus, values: Partial<RunRow> = {}): RunRow {
    const saved = runs.update(run.id, { failure: null, resumeAt: null, ...values, status });
    tasks.move(run.taskId, TASK_STATES[status]);
    if (run.status !== status) log.info("Run status changed", { runId: run.id, status });
    return saved;
  }

  function closeStep(step: StepRow, end: StepEnd, startedAt: number): void {
    const time = { durationMs: (step.durationMs ?? 0) + (Date.now() - startedAt), finishedAt: now() };
    if (end.kind === "interrupted") {
      runs.updateStep(step.id, { ...time, status: RunStepStatus.INTERRUPTED });
      return;
    }
    const values = { failure: null, ...end.values, ...time };
    const status = {
      blocked: RunStepStatus.FAILED,
      failed: RunStepStatus.FAILED,
      passed: RunStepStatus.PASSED,
      skipped: RunStepStatus.SKIPPED,
      waiting: RunStepStatus.WAITING
    };
    const failure = end.kind === "blocked" ? { failure: end.failure } : {};
    runs.updateStep(step.id, { ...values, ...failure, status: status[end.kind] });
  }

  /** What steps that ran together leave the run with. Returns whether it goes on by itself. */
  function settle(run: RunRow, ends: ReadonlyArray<StepEnd>): boolean {
    if (ends.some((end) => end.kind === "interrupted")) return false;
    const failure = ends.find((end) => end.kind === "blocked")?.failure;
    if (failure) {
      setStatus(run, RunStatus.BLOCKED, { failure });
      return false;
    }
    const waiting = ends.filter((end) => end.kind === "waiting");
    /** A question needs the user; the rest goes on together with the answer. */
    const first = waiting.find((end) => end.status === RunStatus.WAITING_ANSWER) ?? waiting[0];
    if (!first) return true;
    const times = waiting.flatMap((end) => end.resumeAt?.getTime() ?? []);
    setStatus(run, first.status, { resumeAt: times.length > 0 ? new Date(Math.max(...times)) : null });
    return false;
  }

  function rulesOf(run: RunRow): FlowRules<StepRow> {
    return {
      affectedBy: (objections) => steps.affectedBy(run, objections),
      flow: stepsOf(run),
      maxFixRounds: run.flowPlan?.maxFixRounds ?? factory.limits().maxFixRounds,
      modules: run.modulePaths,
      partsOf: (kind) => steps.partsOf(run, kind)
    };
  }

  /** Opens a planned step, or goes on with the one that was waiting. */
  function openStep(
    run: RunRow,
    history: ReadonlyArray<StepRow>,
    planned: PlannedStep,
    status: RunStepStatus
  ): { step: StepRow; isContinued: boolean } {
    const waiting = waitingFor(history, planned);
    if (!waiting) {
      const step = runs.addStep({ ...planned, runId: run.id, startCommit: run.headCommit, status });
      return { isContinued: false, step };
    }
    if (status !== waiting.status) runs.updateStep(waiting.id, { status });
    /** As it was saved: when it paused tells an answer from a renewed limit. */
    return { isContinued: true, step: waiting };
  }

  function openQuestions(runId: string): Set<string> {
    const open = runs.questions(runId).filter((question) => question.answer === null);
    return new Set(open.map((question) => question.stepId));
  }

  /** A routine has no card until it has a change for the user to look at. */
  function showChange({ flow, id, projectId, task, taskId }: RunRow, history: ReadonlyArray<StepRow>): void {
    if (!(isRoutine(flow) && makesChange(flow)) || tasks.find(taskId)) return;
    const build = history.findLast((step) => step.kind === RunStepKind.BUILD && step.changedFiles.length > 0);
    if (build?.status !== RunStepStatus.PASSED) return;
    routines.addChange({ id, projectId, taskId }, flow, {
      criteria: task.criteria,
      description: build.result?.notes ?? "",
      kind: TaskKind.TASK,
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
      const planned = nextSteps(history, rulesOf(run));
      if (!planned) {
        await finish(run, run.flow === RunFlow.FEATURE ? RunStatus.PLANNED : RunStatus.REPORTED);
        return;
      }
      const [first] = planned;
      if (first && flowStep(run, first.kind)?.actor === StepActor.USER) {
        openStep(run, history, first, RunStepStatus.WAITING);
        setStatus(run, RunStatus.WAITING_DECISION);
        return;
      }
      const unanswered = openQuestions(runId);
      const ready = planned.filter((item) => !unanswered.has(waitingFor(history, item)?.id ?? ""));
      if (ready.length === 0) {
        setStatus(run, RunStatus.WAITING_ANSWER);
        return;
      }
      const opened = ready.map((item) => openStep(run, history, item, RunStepStatus.RUNNING));
      const ends = await Promise.all(opened.map((item) => perform(run, history, item, signal)));
      if (!settle(run, ends)) return;
    }
  }

  /** One step from its opening to its saved end. */
  async function perform(
    run: RunRow,
    history: ReadonlyArray<StepRow>,
    { isContinued, step }: { step: StepRow; isContinued: boolean },
    signal: AbortSignal
  ): Promise<StepEnd> {
    const { id: runId } = run;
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
    closeStep(step, end, startedAt);
    log.info("Run step finished", { end: end.kind, kind: step.kind, round: step.round, runId });
    return end;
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

  /**
   * Slices of a feature go one at a time and in the order of the plan: each starts from a main branch that already
   * has what it builds on. A slice the user has deleted holds nobody.
   */
  function sliceHold({ dependsOn, id, parentId }: Task): HoldReason | null {
    if (parentId === null) return null;
    const isBusy = tasks.slices(parentId).some((slice) => slice.id !== id && tasks.hasRun(slice.id));
    const isEarly = dependsOn.some((needed) => (tasks.find(needed)?.state ?? TaskState.DONE) !== TaskState.DONE);
    return isBusy || isEarly ? HoldReason.SLICE : null;
  }

  function hasRoom({ flow, id, projectId, status }: RunRow): boolean {
    const last = runs.steps(id).at(-1);
    const lastStep = last ? { kind: last.kind, status: last.status } : null;
    const keepsPlace = KEEPS_PLACE.has(status) && !isIdea({ flow, status });
    return keepsPlace || isPublishing({ lastStep }) || !holdOf({ flow, projectId, runId: id });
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

  function closeWaiting(runId: string, status: RunStepStatus): void {
    for (const step of runs.steps(runId)) {
      if (step.status === RunStepStatus.WAITING) runs.updateStep(step.id, { finishedAt: now(), status });
    }
  }

  /** Keeps the change as a file, because its commits go with the checkout and the branch. */
  async function finish(run: RunRow, status: RunStatus): Promise<RunRow> {
    const patch = await patchOf(run);
    const folder = path.join(transcriptsDir, run.id);
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(path.join(folder, PATCH_FILE), patch, { mode: 0o600 });
    closeWaiting(run.id, status === RunStatus.MERGED ? RunStepStatus.PASSED : RunStepStatus.INTERRUPTED);
    const saved = setStatus(run, status, { finishedAt: now() });
    const [, project] = projects.find(run.projectId);
    if (project) await removeWorktree(project.path, worktreeFolder(worktreesDir, run.id), run.branch);
    promote();
    return saved;
  }

  /** A pull request that ends with another commit than the published one has been changed by hand. */
  function merged(run: RunRow, { headCommit }: PullRequest): Promise<RunRow> {
    const isOwn = options.autonomy?.merged(run.id, headCommit) ?? false;
    if (isOwn) addMergeDecision(run.id, true);
    runs.saveOutcome(run.id, { isEdited: headCommit !== run.publishedCommit });
    return finish(run, RunStatus.MERGED);
  }

  function addMergeDecision(runId: string, isAutomatic: boolean): void {
    const last = runs.steps(runId).at(-1);
    const waitingMs = Math.max(0, now().getTime() - (last?.finishedAt ?? now()).getTime());
    runs.addDecision(runId, {
      isAutomatic,
      kind: DecisionKind.MERGE,
      reason: "",
      reviewMs: 0,
      stepId: last?.id ?? null,
      waitingMs
    });
  }

  /** Says once in the log why a change the factory could have merged waits for the user, and looks again later. */
  function leaveToUser(run: RunRow, reason: string | null): void {
    const before = judged.get(run.id);
    judged.set(run.id, { reason, until: now().getTime() + JUDGE_AGAIN_MS });
    if (reason === null || before?.reason === reason) return;
    const stepId = runs.steps(run.id).at(-1)?.id ?? null;
    const text = i18next.t("autonomy:notMerged", { reason });
    if (stepId) runs.addEvent({ kind: RunEventKind.MESSAGE, runId: run.id, stepId, text });
  }

  function isJudgedLater(run: RunRow): boolean {
    return (judged.get(run.id)?.until ?? 0) > now().getTime();
  }

  /** The approval of level 2, given in place of the user's and marked as such. */
  async function approveAlone(run: RunRow, autonomy: AutonomyService): Promise<void> {
    if (!(run.isToolPatch && autonomy.isAllowed(run.projectId)) || isJudgedLater(run)) return;
    const judgement = await autonomy.judge(run, null);
    if ("missing" in judgement) {
      leaveToUser(run, judgement.missing);
      return;
    }
    /** The user may have decided, or switched it off, while GitHub was answering. */
    const current = runs.find(run.id);
    const history = runs.steps(run.id);
    const last = history.at(-1);
    const isSame = current?.status === RunStatus.WAITING_DECISION && current.headCommit === judgement.facts.commit;
    if (!(isSame && last?.kind === RunStepKind.DECISION && autonomy.isAllowed(run.projectId))) return;
    if (approvalRefusal(current, history) !== null) return;
    runs.transaction(() => {
      const decision = { isAutomatic: true, kind: DecisionKind.APPROVE, reason: "", reviewMs: 0, waitingMs: 0 };
      runs.addDecision(run.id, { ...decision, stepId: last.id });
      closeDecision(current, last, true);
    });
    goOn(current);
  }

  /** Everything is asked again, and the switches once more in the moment before the merge. */
  async function mergeAlone(run: RunRow, pull: PullRequest, autonomy: AutonomyService): Promise<void> {
    if (pull.ci === CiState.PENDING || merging.has(run.id) || isJudgedLater(run)) return;
    if (!(autonomy.isAllowed(run.projectId) && autonomy.wasApprovedByServer(run.id))) return;
    const judgement = await autonomy.judge(run, pull);
    if ("missing" in judgement) {
      leaveToUser(run, judgement.missing);
      return;
    }
    const [, project] = projects.find(run.projectId);
    const repository = repositorySlug(project?.remoteUrl ?? null);
    const { facts } = judgement;
    if (!(repository && pull.url) || merging.has(run.id)) return;
    merging.add(run.id);
    try {
      const [error] = await codeHost.merge(repository, pull.url, facts.commit, () => {
        const current = runs.find(run.id);
        const isSame = current?.status === RunStatus.PUBLISHED && current.publishedCommit === facts.commit;
        if (!(isSame && autonomy.isAllowed(run.projectId))) return false;
        autonomy.asked(run, facts);
        return true;
      });
      const current = runs.find(run.id);
      if (error || current?.status !== RunStatus.PUBLISHED) {
        if (error) leaveToUser(run, error.message);
        return;
      }
      log.info("Change merged automatically", { commit: facts.commit, runId: run.id });
      await merged(runs.update(run.id, { ci: pull.ci }), pull);
      await cleanBranches(repository, run, project);
    } finally {
      merging.delete(run.id);
    }
  }

  async function cleanBranches(repository: string, { branch }: RunRow, project: Project | null): Promise<void> {
    await codeHost.deleteBranch(repository, branch);
    if (project) await git(project.path, ["branch", "--delete", "--remotes", `origin/${branch}`]);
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
      if (options.autonomy) await mergeAlone(current, pull, options.autonomy);
      return;
    }
    if (pull.state === PullState.MERGED) await merged(current, pull);
    else await finish(current, RunStatus.CLOSED);
  }

  async function look(): Promise<void> {
    for (const run of runs.withStatus([RunStatus.WAITING_LIMIT, RunStatus.WAITING_GITHUB])) {
      if (run.resumeAt && run.resumeAt <= now()) goOn(run);
    }
    for (const run of runs.withStatus([RunStatus.PUBLISHED])) await follow(run);
    if (options.autonomy) {
      for (const run of runs.withStatus([RunStatus.WAITING_DECISION])) await approveAlone(run, options.autonomy);
    }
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
    /** A feature is prepared only where its slices could be built. */
    const isChange = makesChange(flow) || flow === RunFlow.FEATURE;
    const needsGithub = isChange || flow === RunFlow.REPOSITORY || flow === RunFlow.TRIAGE;
    if (!project.enabled) return i18next.t("errors:projectDisabled");
    if (isChange && project.lines[line].level < 1) return i18next.t("errors:lineOnlyReports");
    if (project.folderState !== FolderState.OK) return i18next.t("errors:noFolderAt", { folder: project.path });
    if (needsGithub && !repositorySlug(project.remoteUrl)) return i18next.t("errors:noGithubRepository");
    return isChange && gateSteps(project).length === 0 ? i18next.t("errors:noGateCommand") : null;
  }

  function taskRefusal(task: Task, project: Project): string | null {
    const { id, kind, modulePaths, parentId, state } = task;
    if (state !== TaskState.READY) return i18next.t("errors:taskNotReady");
    if (kind === TaskKind.FEATURE) return tasks.slices(id).length > 0 ? i18next.t("errors:featureHasSlices") : null;
    if (kind === TaskKind.SLICE && !(parentId && specs.find(parentId)?.planApprovedAt)) {
      return i18next.t("errors:planNotApproved");
    }
    const known = project.modules.map((module) => module.path);
    const unknown = modulePaths.filter((path) => !known.includes(path));
    return unknown.length > 0 ? i18next.t("errors:unknownModules", { paths: unknown.join(", ") }) : null;
  }

  async function missingPlugins({ plugins }: Pick<Staff, "plugins">, project: Project): Promise<Result<true>> {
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
  function crewFor(
    { flow, modulePath, modulePaths, project, task: { memberId } }: Order,
    flowPlan: FlowPlan | null
  ): Result<Pick<Staff, "config" | "plugins">> {
    if (flow === RunFlow.REPOSITORY) return [null, { config: emptyConfig(agents.version), plugins: [] }];
    return isRoutine(flow) && !makesChange(flow)
      ? steps.reporterFor(project, flow, memberId)
      : steps.teamFor(project, { flow, flowPlan, memberId, modulePath, modulePaths });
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
    const { flow, isContained, modulePath, modulePaths, onCreated, project, task, taskId } = order;
    const refused = refusalOf(order);
    if (refused) return [refused, null];
    /** Read once. An edit made from here on is for the runs after this one. */
    const flowPlan = options.flows.current(flow);
    const [crewError, crew] = crewFor(order, flowPlan);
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
      flowPlan,
      isContained,
      modulePath,
      modulePaths,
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

  /** The approval the slices are made and built on. A document sent back loses the one it had. */
  function approveDocument({ taskId }: RunRow, step: StepRow, isApproved: boolean): void {
    if (step.kind === RunStepKind.PLAN_APPROVAL) specs.approve(taskId, "plan", isApproved);
    if (step.kind !== RunStepKind.SPEC_APPROVAL) return;
    specs.approve(taskId, "spec", isApproved);
    const spec = specs.read(taskId, DocumentName.SPEC);
    if (!(isApproved && spec)) return;
    tasks.setCriteria(
      taskId,
      criteriaOf(spec).map(({ id, text }) => `${id}: ${text}`)
    );
    const content = withHeader(spec, "Status", "clarified");
    specs.save(taskId, { content, name: DocumentName.SPEC, runId: step.runId, stepId: step.id });
  }

  function closeDecision(run: RunRow, last: StepRow | undefined, isApproved: boolean): void {
    let step = last;
    if (last?.kind === RunStepKind.PUBLISH) {
      runs.updateStep(last.id, { finishedAt: now(), status: RunStepStatus.PASSED });
      const { headCommit: startCommit, id: runId } = run;
      const status = RunStepStatus.WAITING;
      step = runs.addStep({ kind: RunStepKind.DECISION, round: last.round, runId, startCommit, status });
    }
    const status = isApproved ? RunStepStatus.PASSED : RunStepStatus.FAILED;
    if (step) runs.updateStep(step.id, { finishedAt: now(), status });
  }

  function guarded(project: Project, { guard }: StartOptions): ServiceError | null {
    const reason = guard?.(project);
    return reason ? holdError(reason, factory.limits()) : null;
  }

  function orderFor(task: Task, project: Project, startOptions: StartOptions): Order {
    const { criteria, description, kind, line, localOnly, memberId, modulePaths, parentId, parts, title } = task;
    const flow = flowOf(task);
    return {
      flow,
      isContained: startOptions.isContained ?? false,
      modulePath: flow === RunFlow.TASK ? (modulePaths[0] ?? null) : null,
      modulePaths: flow === RunFlow.FEATURE ? [] : inOrder(modulePaths, project.modules),
      project,
      recheck(current) {
        const latest = tasks.find(task.id);
        if (!latest) return new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTask"));
        const refused = taskRefusal(latest, current);
        if (refused) return new ServiceError(ServiceErrorCode.VALIDATION, refused);
        if (latest.updatedAt !== task.updatedAt) {
          return new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:taskChangedAtStart"));
        }
        const held = sliceHold(latest);
        return held ? holdError(held, factory.limits()) : guarded(current, startOptions);
      },
      task: { criteria, description, kind, line, localOnly, memberId, parentId, parts, title },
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
      /** Research can leave several questions; the run goes on when the last one is answered. */
      const waiting = runs.steps(runId).filter((step) => step.status === RunStepStatus.WAITING);
      const unanswered = openQuestions(runId);
      return [null, waiting.some((step) => unanswered.has(step.id)) ? runs.toRun(run) : goOn(run)];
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

    async decide(runId: string, { kind, openedAt, reason, stepId }: DecisionInput): Promise<Result<Run>> {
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
      /** The page may still show the version before this one. */
      if (stepId && stepId !== last?.id) {
        return refusal(i18next.t("errors:decisionStale"), ServiceErrorCode.ALREADY_EXISTS);
      }
      const refused = kind === DecisionKind.APPROVE ? approvalRefusal(run, history) : null;
      if (refused) return refusal(refused);
      const time = now().getTime();
      const readyAt = (last?.finishedAt ?? last?.startedAt ?? now()).getTime();
      const reviewMs = Math.max(0, time - Math.max(readyAt, Date.parse(openedAt)));
      const decision = { kind, reason, reviewMs, stepId: last?.id ?? null, waitingMs: Math.max(0, time - readyAt) };
      if (kind === DecisionKind.DISCARD) {
        runs.addDecision(runId, decision);
        return [null, runs.toRun(await finish(run, RunStatus.DISCARDED))];
      }

      runs.transaction(() => {
        runs.addDecision(runId, decision);
        if (last) approveDocument(run, last, kind === DecisionKind.APPROVE);
        closeDecision(run, last, kind === DecisionKind.APPROVE);
      });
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
          canApprove: run.status === RunStatus.WAITING_DECISION && approvalRefusal(run, history) === null,
          cards: routines.cardsOf(runId),
          decisions: runs.decisions(runId),
          documents: specs.latest(run.flow === RunFlow.FEATURE ? run.taskId : (run.task.parentId ?? "")),
          evidence: evidenceNow(runs.evidence(runId), { headCommit: run.headCommit, steps: history }),
          hold:
            run.status === RunStatus.WAITING_SLOT
              ? holdOf({ flow: run.flow, projectId: run.projectId, runId: run.id })
              : null,
          notes: runs.notes(runId),
          outcome: runs.outcome(runId),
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

    /** The same for a task of the board, which also waits for the slices before it. */
    holdOfTask: (task: Task): HoldReason | null =>
      sliceHold(task) ?? holdOf({ flow: flowOf(task), projectId: task.projectId }),

    /** Resolves when the run has nothing more to do by itself. */
    async idle(runId: string): Promise<void> {
      while (active.has(runId)) await active.get(runId)?.finished;
    },

    list(projectId?: string): Result<Array<RunSummary>> {
      try {
        return [null, runs.list(projectId)];
      } catch (error) {
        return [categorizeServiceError(error, "List runs"), null];
      }
    },

    async merge(runId: string): Promise<Result<Run>> {
      const [error, run] = open(runId, new Set([RunStatus.PUBLISHED]));
      if (error) return [error, null];
      if (merging.has(runId)) return refusal(i18next.t("errors:runCannot"), ServiceErrorCode.ALREADY_EXISTS);
      const [, project] = projects.find(run.projectId);
      const repository = repositorySlug(project?.remoteUrl ?? null);
      if (!(repository && run.prUrl && run.publishedCommit)) return refusal(i18next.t("errors:noGithubRepository"));
      /** Asked now, because what the page shows may be a minute old. */
      const [pullError, pull] = await codeHost.pullRequest(run.prUrl);
      if (pullError) return [pullError, null];
      if (pull.ci !== CiState.PASSED && pull.ci !== CiState.NONE) return refusal(i18next.t("errors:ciNotGreen"));
      if (pull.state === PullState.OPEN) {
        /** Still open, so an earlier try of the factory came to nothing and this merge is the user's. */
        options.autonomy?.forget(runId);
        const [mergeError] = await codeHost.merge(repository, run.prUrl, run.publishedCommit);
        if (mergeError) return [mergeError, null];
      }
      const current = runs.find(runId);
      if (current?.status !== RunStatus.PUBLISHED) return refusal(i18next.t("errors:runCannot"));
      addMergeDecision(runId, false);
      const saved = await merged(runs.update(runId, { ci: pull.ci }), pull);
      await cleanBranches(repository, run, project);
      return [null, runs.toRun(saved)];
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

    /** The picture behind a piece of evidence. */
    screen(runId: string, evidenceId: number): Result<Buffer> {
      const found = runs.evidence(runId).find((item) => item.id === evidenceId);
      const isScreen = found?.kind === EvidenceKind.SCREENSHOT && found.isVerified;
      const file = isScreen ? screenFile(transcriptsDir, runId, found.ref) : null;
      if (!(file && existsSync(file))) return refusal(i18next.t("errors:noEvidence"), ServiceErrorCode.NOT_FOUND);
      return [null, readFileSync(file)];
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
          isContained: startOptions.isContained ?? false,
          modulePath: null,
          modulePaths: [],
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
      closeWaiting(runId, RunStepStatus.INTERRUPTED);
      return [null, runs.toRun(setStatus(current, RunStatus.STOPPED))];
    },

    subscribe: runs.subscribe,

    tick
  };
}
