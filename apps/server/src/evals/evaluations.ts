import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getLogger } from "@logtape/logtape";
import { EVALUATED_FLOWS } from "@szumworks/shared/constants/evaluation";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type {
  CaseInput,
  ChoiceInput,
  Evaluation,
  EvaluationDetails,
  EvaluationInput,
  Evaluations,
  Proposal,
  Trial
} from "@szumworks/shared/schemas/evaluation";
import type { FlowPlan } from "@szumworks/shared/schemas/flow";
import type { Project } from "@szumworks/shared/schemas/project";
import type { ConfigVersion, FileChange, RunDetails } from "@szumworks/shared/schemas/run";
import type { Member } from "@szumworks/shared/schemas/team";
import {
  CaseSet,
  CaseState,
  ChoiceKind,
  EvaluationStatus,
  StopReason,
  TrialOutcome,
  VariantKind
} from "@szumworks/shared/types/evaluation";
import { FailureCode, RunStatus } from "@szumworks/shared/types/run";
import { configChanges } from "@szumworks/shared/utils/config-change";
import { estimateUsd } from "@szumworks/shared/utils/evaluation";
import { builtInContent, isSameContent } from "@szumworks/shared/utils/flow";
import { eq } from "drizzle-orm";
import i18next from "i18next";
import type { AgentRunner } from "#adapters/agent-runner";
import type { ProcessRegistry } from "#adapters/processes";
import type { TaskRepository } from "#board/repository";
import { git } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { configVersions } from "#db/schema";
import type { Engine } from "#engine/engine";
import { teamConfig } from "#engine/members";
import type { RunRepository, RunRow } from "#engine/repository";
import { createBench } from "#evals/bench";
import { SMALLEST_USD, withBudget } from "#evals/budget";
import { createCases } from "#evals/cases";
import { type Lab, openLab } from "#evals/lab";
import type { ChoiceRecord, FlowSwitch, MemberSwitch, VariantFlow } from "#evals/records";
import {
  createEvaluationRepository,
  type EvaluationRow,
  type TrialRow,
  toEvaluation,
  toTrial
} from "#evals/repository";
import { createScoring, type Score } from "#evals/scoring";
import { createCaseStore } from "#evals/store";
import { flowSwitchesTo, isSameInput, prepareVariants, sourcesDigest, switchesTo } from "#evals/variants";
import type { FlowRepository } from "#flows/repository";
import type { FactorySettings } from "#foreman/settings";
import type { SpecRepository } from "#specs/repository";
import type { TeamRepository } from "#team/repository";
import { memberInput } from "#team/versions";

const log = getLogger(["app", "evals"]);

/** How often a run that waits for the subscription's limit is looked at. */
const LOOK_MS = 1000;

/** Between the end of one part of a run and the start of the next. */
const PAUSE_MS = 20;

/** The run is on its way, or goes on by itself. */
const MOVING = new Set<RunStatus>([
  RunStatus.RUNNING,
  RunStatus.WAITING_GITHUB,
  RunStatus.WAITING_LIMIT,
  RunStatus.WAITING_SLOT
]);

/** Sessions that failed one after another say that Claude is away, not that the variants are bad. */
const FAILURES_IN_ROW = 2;

type Active = {
  id: string;
  budgetUsd: number;
  controller: AbortController;
  finished: Promise<void>;
  /** A session was ended by the budget and not by a limit of its own. */
  isCut: boolean;
  failures: number;
};

export type EvaluationsOptions = {
  agents: AgentRunner;
  catalog(): AgentCatalog;
  claudeDir: string;
  database: AppDatabase;
  dataDir: string;
  engine: Pick<Engine, "details" | "diff">;
  factory: Pick<FactorySettings, "limits">;
  flows: FlowRepository;
  now?(): Date;
  port: number;
  processes?: ProcessRegistry;
  projects: CatalogRepository;
  retryDelayMs?: number;
  runs: RunRepository;
  specs: SpecRepository;
  tasks: TaskRepository;
  team: TeamRepository;
  tickMs?: number;
  transcriptsDir: string;
};

export type EvaluationService = ReturnType<typeof createEvaluations>;

function refusal(message: string, code: ServiceErrorCode = ServiceErrorCode.VALIDATION): [ServiceError, null] {
  return [new ServiceError(code, message), null];
}

/** Every checkout of a repository, where its later commits lie open. */
async function checkoutsOf(project: Project): Promise<Array<string>> {
  const [error, list] = await git(project.path, ["worktree", "list", "--porcelain", "-z"]);
  const others = error ? [] : list.split("\0").filter((line) => line.startsWith("worktree "));
  return [project.path, ...others.map((line) => line.slice("worktree ".length))];
}

/** Where the answer to a case can be found: the projects themselves and everything checked out from them. */
type Closed = { folders: ReadonlyArray<string> };

type Purse = { leftUsd(): number; onCut(): void };

/** Opens the storage of the trials. The budget belongs to the evaluation, which is made only after it. */
export async function openEvaluations(options: EvaluationsOptions): Promise<Result<EvaluationService>> {
  const { catalog, claudeDir, dataDir, factory, now, port, processes, retryDelayMs, tickMs } = options;
  const closed: Closed = { folders: [] };
  const purse: Purse = { leftUsd: () => 0, onCut: () => undefined };
  const agents = withBudget(options.agents, {
    leftUsd: () => purse.leftUsd(),
    onCut: () => purse.onCut()
  });
  const [error, lab] = await openLab(path.join(dataDir, "evals"), {
    agents,
    catalog,
    claudeDir,
    dataDir,
    hidden: () => closed.folders,
    limits: factory.limits,
    now,
    port,
    processes,
    retryDelayMs,
    tickMs
  });
  return error ? [error, null] : [null, createEvaluations({ ...options, agents }, { closed, lab, purse })];
}

/**
 * Compares variants of the team on saved cases. One evaluation runs at a time and its trials one after another, so
 * the budget is never promised twice. Like a run, it goes on after a restart from what is saved.
 */
function createEvaluations(
  options: EvaluationsOptions,
  { closed, lab, purse }: { closed: Closed; lab: Lab; purse: Purse }
) {
  const { agents, catalog, claudeDir, database, dataDir, factory, flows } = options;
  const { now = () => new Date(), port, processes, projects, runs, team } = options;
  const home = path.join(dataDir, "evals");
  const reposDir = path.join(home, "repos");
  const evaluations = createEvaluationRepository(database);
  const store = createCaseStore({ folder: path.join(home, "cases.git"), reposDir });
  let active: Active | null = null;
  let isClosing = false;

  function hidden(): ReadonlyArray<string> {
    return closed.folders;
  }

  purse.leftUsd = () => (active ? active.budgetUsd - spentUsd(active.id) : 0);
  purse.onCut = () => {
    if (active) active.isCut = true;
  };
  const bench = createBench({ dataDir, hidden, port, processes, worktreesDir: lab.worktreesDir });
  const cases = createCases({ ...options, bench, store });
  const scoring = createScoring({ agents, bench, dataDir, hidden, lab, store });
  const { runs: trialRuns } = lab;

  function spentUsd(evaluationId: string): number {
    const trials = evaluations.trials(evaluationId);
    const judged = trials.reduce((sum, trial) => sum + trial.judgeCostUsd, 0);
    return judged + trialRuns.spentOn(trials.map((trial) => trial.id));
  }

  function toDto(row: EvaluationRow): Evaluation {
    return toEvaluation(row, evaluations.trials(row.id), spentUsd(row.id));
  }

  function currentFlows(): Array<VariantFlow> {
    return EVALUATED_FLOWS.map((flow) => ({ flow, flowPlan: flows.current(flow) }));
  }

  function planOf(flow: VariantFlow["flow"], version: number): Result<FlowPlan | null> {
    const found = flows.versionOf(flow, version);
    return found
      ? [null, { ...found.content, version }]
      : refusal(i18next.t("errors:flow.noVersion"), ServiceErrorCode.NOT_FOUND);
  }

  function configFor(
    project: Project,
    members: Array<Member>,
    own: ReadonlyArray<VariantFlow>,
    known = catalog()
  ): ConfigVersion {
    return teamConfig({ catalog: known, claudeDir, flows: own, members, project, sdk: agents.version });
  }

  function digestOf(project: Project, teams: ReadonlyArray<{ members: Array<Member> }>): string {
    const known = catalog();
    const configs = teams.map(({ members }) => configFor(project, members, [], known));
    return sourcesDigest(configs, factory.limits().maxFixRounds);
  }

  function hasSameSources(row: EvaluationRow): boolean {
    const [error, project] = projects.find(row.projectId);
    return !error && digestOf(project, row.variants) === row.sourcesDigest;
  }

  async function findClosed(): Promise<void> {
    const [error, list] = projects.list();
    if (error) throw error;
    closed.folders = [...new Set((await Promise.all(list.map(checkoutsOf))).flat())];
  }

  function end(row: EvaluationRow, status: EvaluationStatus, reason: StopReason | null = null, detail = ""): void {
    const finishedAt = status === EvaluationStatus.DONE ? now() : null;
    evaluations.update(row.id, { finishedAt, status, stopDetail: detail, stopReason: reason });
    log.info("Evaluation ended", { evaluationId: row.id, reason, status });
  }

  /** Until nothing happens in the run by itself any more. */
  async function settled(runId: string, signal: AbortSignal): Promise<RunRow> {
    while (true) {
      await Promise.race([lab.engine.idle(runId), delay(LOOK_MS * 60, null, { signal }).catch(() => undefined)]);
      const run = trialRuns.find(runId);
      if (!run) throw new ServiceError(ServiceErrorCode.NOT_FOUND, `run ${runId}`);
      if (signal.aborted || !MOVING.has(run.status)) return run;
      const pause = run.status === RunStatus.RUNNING ? PAUSE_MS : LOOK_MS;
      await delay(pause, null, { signal }).catch(() => undefined);
    }
  }

  /** Throws the change away; what was said and the diff stay. */
  async function clear(run: RunRow, repo: string): Promise<void> {
    if (run.status === RunStatus.WAITING_ANSWER) await lab.engine.stop(run.id);
    const openedAt = now().toISOString();
    const [error] = await lab.engine.decide(run.id, { kind: "discard", openedAt, reason: "" });
    if (error) throw error;
    rmSync(repo, { force: true, recursive: true });
  }

  /** Starts the run of a trial, or goes on with the one that was stopped. */
  async function runOf(trial: TrialRow, row: EvaluationRow): Promise<Result<RunRow>> {
    const evalCase = cases.find(trial.caseId);
    if (!evalCase) return refusal(i18next.t("errors:noCase"), ServiceErrorCode.NOT_FOUND);
    const [projectError, project] = cases.projectFor(evalCase);
    if (projectError) return [projectError, null];
    const { flows: own = [], members = [] } = row.variants[trial.variant] ?? {};
    const repo = path.join(reposDir, trial.id);
    const open = lab.openRun(trial.id);
    if (open && existsSync(repo)) {
      if (open.status === RunStatus.STOPPED) {
        lab.enter({ evalCase, flows: own, members, project, repo, trialId: trial.id });
        const [retryError] = lab.engine.retry(open.id);
        if (retryError) return [retryError, null];
      }
      return [null, open];
    }
    const [repoError] = await store.repositoryFor(evalCase.id, trial.id, project.mainBranch);
    if (repoError) return [repoError, null];
    lab.enter({ evalCase, flows: own, members, project, repo, trialId: trial.id });
    const [startError, run] = await lab.engine.start(trial.id);
    if (startError) return [startError, null];
    const created = trialRuns.find(run.id);
    return created ? [null, created] : refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
  }

  function saveScore(trial: TrialRow, run: RunRow, { halt: _, ...score }: Score): void {
    const { costUsd, durationMs } = trialRuns.toRun(run);
    const rounds = Math.max(0, ...trialRuns.steps(run.id).map((step) => step.round));
    evaluations.updateTrial(trial.id, { ...score, costUsd, durationMs, rounds });
  }

  /** One trial from a clean checkout to its score. Returns whether the evaluation goes on. */
  async function attempt(entry: Active, row: EvaluationRow, trial: TrialRow): Promise<boolean> {
    const { signal } = entry.controller;
    entry.isCut = false;
    evaluations.updateTrial(trial.id, { startedAt: trial.startedAt ?? now() });
    const [startError, started] = await runOf(trial, row);
    if (startError) {
      end(row, EvaluationStatus.STOPPED, StopReason.ERROR, startError.message);
      return false;
    }
    evaluations.updateTrial(trial.id, { runId: started.id });
    let run = await settled(started.id, signal);
    const evalCase = cases.find(trial.caseId);
    const [projectError, project] = evalCase ? cases.projectFor(evalCase) : refusal(i18next.t("errors:noCase"));
    if (signal.aborted) {
      /** A server that closes leaves the run to the next one; a stop by the user is a stop of the run. */
      if (!isClosing && MOVING.has(run.status)) await lab.engine.stop(run.id);
      return false;
    }
    if (projectError || !evalCase) {
      end(row, EvaluationStatus.STOPPED, StopReason.ERROR, projectError?.message);
      return false;
    }
    const repo = path.join(reposDir, trial.id);
    let score = await scoring.score(run, {
      evalCase,
      isCut: () => entry.isCut || entry.budgetUsd - spentUsd(row.id) < SMALLEST_USD,
      judgeModel: row.judgeModel,
      onJudged: (costUsd) => {
        const before = evaluations.findTrial(trial.id)?.judgeCostUsd ?? 0;
        evaluations.updateTrial(trial.id, { judgeCostUsd: before + costUsd });
      },
      project,
      repo,
      signal
    });
    if (signal.aborted) return false;
    const isSame = hasSameSources(row);
    /** It may have begun with one set of skills and ended with another. */
    if (!isSame) score = { ...score, halt: StopReason.SOURCES_CHANGED, outcome: TrialOutcome.VOID };
    run = trialRuns.find(run.id) ?? run;
    saveScore(trial, run, score);
    await clear(run, repo);
    log.info("Trial scored", { evaluationId: row.id, outcome: score.outcome, trialId: trial.id });

    entry.failures = score.reason?.code === FailureCode.AGENT_FAILED ? entry.failures + 1 : 0;
    const halt = score.halt ?? (entry.failures >= FAILURES_IN_ROW ? StopReason.ERROR : null);
    if (halt) end(row, EvaluationStatus.STOPPED, halt, score.reason?.detail);
    return halt === null;
  }

  async function drive(entry: Active): Promise<void> {
    await findClosed();
    while (!entry.controller.signal.aborted) {
      const row = evaluations.find(entry.id);
      if (row?.status !== EvaluationStatus.RUNNING) return;
      const trial = evaluations.next(entry.id);
      if (!trial) {
        end(row, EvaluationStatus.DONE);
        return;
      }
      if (!hasSameSources(row)) {
        end(row, EvaluationStatus.STOPPED, StopReason.SOURCES_CHANGED);
        return;
      }
      if (entry.budgetUsd - spentUsd(entry.id) < SMALLEST_USD && !lab.openRun(trial.id)) {
        end(row, EvaluationStatus.STOPPED, StopReason.BUDGET);
        return;
      }
      if (!(await attempt(entry, row, trial))) return;
    }
  }

  function launch({ budgetUsd, id }: EvaluationRow): Active {
    const entry: Active = {
      budgetUsd,
      controller: new AbortController(),
      failures: 0,
      finished: Promise.resolve(),
      id,
      isCut: false
    };
    active = entry;
    entry.finished = drive(entry)
      .catch((error: unknown) => {
        log.error("Evaluation failed", { error, evaluationId: id });
        const row = evaluations.find(id);
        const { message } = categorizeServiceError(error, "Evaluation");
        if (row) end(row, EvaluationStatus.STOPPED, StopReason.ERROR, message);
      })
      .finally(() => {
        if (active === entry) active = null;
      });
    return entry;
  }

  function open(id: string, isAllowed: (row: EvaluationRow) => boolean): Result<EvaluationRow> {
    const row = evaluations.find(id);
    if (!row) return refusal(i18next.t("errors:noEvaluation"), ServiceErrorCode.NOT_FOUND);
    return isAllowed(row)
      ? [null, row]
      : refusal(i18next.t("errors:evaluationCannot"), ServiceErrorCode.ALREADY_EXISTS);
  }

  function busy(): [ServiceError, null] | null {
    if (isClosing) return refusal(i18next.t("errors:appClosing"), ServiceErrorCode.UNAVAILABLE);
    return active ? refusal(i18next.t("errors:evaluationRunning"), ServiceErrorCode.ALREADY_EXISTS) : null;
  }

  function teamOf(projectId: string): Result<{ members: Array<Member>; project: Project }> {
    const [projectError, project] = projects.find(projectId);
    if (projectError) return [projectError, null];
    const [teamError, members] = team.team(project, catalog());
    return teamError ? [teamError, null] : [null, { members, project }];
  }

  function start(input: EvaluationInput): Result<Evaluation> {
    const refused = busy();
    if (refused) return refused;
    const [teamError, current] = teamOf(input.projectId);
    if (teamError) return [teamError, null];
    const { members, project } = current;
    const chosen = [...new Set(input.caseIds)].map((id) => cases.find(id));
    for (const item of chosen) {
      if (item?.projectId !== project.id || item.set !== input.set) return refusal(i18next.t("errors:noCase"));
      if (item.state !== CaseState.READY) return refusal(i18next.t("errors:caseNotReady", { title: item.task.title }));
    }
    const known = catalog();
    const others = input.variants.filter((variant) => variant.kind !== VariantKind.CURRENT);
    const [variantsError, variants] = prepareVariants([{ kind: VariantKind.CURRENT }, ...others], {
      configOf: (list, own) => configFor(project, list, own, known),
      flows: currentFlows(),
      members,
      planOf,
      saveConfig: runs.saveConfig,
      snapshotOf: team.snapshot
    });
    if (variantsError) return [variantsError, null];
    const numbers = Array.from({ length: input.trials }, (_, index) => index + 1);
    /** Round by round, so that an evaluation cut short has still tried every variant alike. */
    const order = numbers.flatMap((number) =>
      chosen.flatMap((item) =>
        item ? variants.map((_, variant) => ({ caseId: item.id, number, title: item.task.title, variant })) : []
      )
    );
    const row = evaluations.create(
      {
        budgetUsd: input.budgetUsd,
        configVersionId: variants[0]?.configVersionId ?? "",
        createdAt: now(),
        judgeModel: input.judgeModel,
        projectId: project.id,
        projectName: project.name,
        set: input.set,
        sourcesDigest: digestOf(project, variants),
        trials: input.trials,
        variants
      },
      order
    );
    launch(row);
    return [null, toDto(row)];
  }

  /** Writes the members one by one; when one cannot be saved, the ones before it are put back. */
  function write(projectId: string, switches: ReadonlyArray<MemberSwitch>, side: "after" | "before"): Result<true> {
    const [projectError, project] = projects.find(projectId);
    if (projectError) return [projectError, null];
    const other = side === "after" ? "before" : "after";
    const known = catalog();
    for (const [index, item] of switches.entries()) {
      const [error] = team.updateMember(item.memberId, project, item[side], known);
      if (!error) continue;
      for (const done of switches.slice(0, index)) team.updateMember(done.memberId, project, done[other], known);
      return [error, null];
    }
    return [null, true];
  }

  /** One transaction of its own for each flow; a variant changes one at most. */
  function writeFlows(switches: ReadonlyArray<FlowSwitch>, side: "after" | "before"): Result<true> {
    for (const item of switches) {
      const basedOn = flows.current(item.flow)?.version ?? 0;
      const [error] = flows.save(item.flow, { basedOn, content: item[side] });
      if (error) return [error, null];
    }
    return [null, true];
  }

  function choose(id: string, { note, variant: index }: ChoiceInput): Result<Evaluation> {
    const [error, row] = open(id, (item) => item.status !== EvaluationStatus.RUNNING);
    if (error) return [error, null];
    if (row.choice && !row.choice.undoneAt) {
      return refusal(i18next.t("errors:choiceMade"), ServiceErrorCode.ALREADY_EXISTS);
    }
    const variant = row.variants[index];
    const frozen = row.variants[0]?.members ?? [];
    if (!variant) return refusal(i18next.t("errors:evaluationCannot"));
    const [teamError, current] = teamOf(row.projectId);
    if (teamError) return [teamError, null];
    const [switchError, switches] = switchesTo(variant, { frozen, team: current.members });
    if (switchError) return [switchError, null];
    const [flowError, flowSwitches] = flowSwitchesTo(variant, {
      current: currentFlows(),
      frozen: row.variants[0]?.flows ?? []
    });
    if (flowError) return [flowError, null];
    const [writeError] = write(row.projectId, switches, "after");
    if (writeError) return [writeError, null];
    const [saveError] = writeFlows(flowSwitches, "after");
    if (saveError) {
      write(row.projectId, switches, "before");
      return [saveError, null];
    }
    const choice: ChoiceRecord = {
      at: now().toISOString(),
      configVersionId: variant.configVersionId,
      flowSwitches,
      kind: switches.length + flowSwitches.length > 0 ? ChoiceKind.APPLIED : ChoiceKind.KEPT,
      note,
      switches,
      undoneAt: null,
      variant: index
    };
    return [null, toDto(evaluations.update(id, { choice }))];
  }

  function undo(id: string): Result<Evaluation> {
    const row = evaluations.find(id);
    if (!row) return refusal(i18next.t("errors:noEvaluation"), ServiceErrorCode.NOT_FOUND);
    const { choice } = row;
    if (!choice || choice.undoneAt) return refusal(i18next.t("errors:noChoice"));
    const [teamError, current] = teamOf(row.projectId);
    if (teamError) return [teamError, null];
    for (const { after, memberId } of choice.switches) {
      const member = current.members.find((item) => item.id === memberId);
      if (!(member && isSameInput(memberInput(member), after))) {
        return refusal(i18next.t("errors:memberChangedSince", { member: member?.settings.name ?? "" }));
      }
    }
    const flowSwitches = choice.flowSwitches ?? [];
    for (const { after, flow } of flowSwitches) {
      if (!isSameContent(flows.current(flow) ?? builtInContent(flow), after)) {
        return refusal(i18next.t("errors:flowChangedSince"));
      }
    }
    const [writeError] = write(row.projectId, choice.switches, "before");
    if (writeError) return [writeError, null];
    const [saveError] = writeFlows(flowSwitches, "before");
    if (saveError) return [saveError, null];
    return [null, toDto(evaluations.update(id, { choice: { ...choice, undoneAt: now().toISOString() } }))];
  }

  function configOfVersion(id: string): ConfigVersion | null {
    return database.orm.select().from(configVersions).where(eq(configVersions.id, id)).get()?.content ?? null;
  }

  /**
   * Projects whose team is not one the regression set has been run with. A change of a member, an agent, a skill, a
   * plugin or the app's own prompts leads here, and nothing starts by itself: trials cost money.
   */
  function proposals(): Array<Proposal> {
    const ready = cases.list().filter((item) => item.set === CaseSet.REGRESSION && item.state === CaseState.READY);
    const done = evaluations
      .list()
      .filter((item) => item.set === CaseSet.REGRESSION && item.status === EvaluationStatus.DONE);
    return [...new Set(ready.map((item) => item.projectId))].flatMap((projectId): Array<Proposal> => {
      const [error, current] = teamOf(projectId);
      if (error) return [];
      const own = ready.filter((item) => item.projectId === projectId);
      const config = configFor(current.project, current.members, currentFlows());
      const past = done.filter((item) => item.projectId === projectId);
      const tried = past.flatMap((item) => item.variants.map((variant) => configOfVersion(variant.configVersionId)));
      const isKnown = tried.some((item) => item !== null && configChanges(item, config).length === 0);
      if (isKnown || current.members.length === 0) return [];
      const last = past[0] ? configOfVersion(past[0].choice?.configVersionId ?? past[0].configVersionId) : null;
      return [
        {
          cases: own.length,
          changes: last ? configChanges(last, config) : [],
          costUsd: estimateUsd(
            own.map((item) => item.runCostUsd),
            1,
            1
          ),
          projectId,
          projectName: current.project.name
        }
      ];
    });
  }

  function trialOfRun(runId: string): TrialRow | null {
    const run = trialRuns.find(runId);
    return run ? evaluations.findTrial(run.taskId) : null;
  }

  return {
    choose,
    /** Leaves the evaluation as it is, so the next start goes on with it. */
    async close(): Promise<void> {
      isClosing = true;
      active?.controller.abort();
      await Promise.all([lab.engine.close(), cases.stop(), active?.finished]);
      lab.close();
    },

    details(id: string): Result<EvaluationDetails> {
      const row = evaluations.find(id);
      if (!row) return refusal(i18next.t("errors:noEvaluation"), ServiceErrorCode.NOT_FOUND);
      return [null, { ...toDto(row), results: evaluations.trials(id).map(toTrial) }];
    },

    draft: cases.draft,

    /** Resolves when nothing happens by itself any more. */
    async idle(): Promise<void> {
      await cases.idle();
      while (active) await active.finished;
    },

    list(): Result<Evaluations> {
      try {
        const list = evaluations.list().map(toDto);
        return [null, { cases: cases.list(), evaluations: list, proposals: proposals() }];
      } catch (error) {
        return [categorizeServiceError(error, "List evaluations"), null];
      }
    },

    /** Goes on with what a previous server left. Call once, when no other server uses the data folder. */
    async recover(): Promise<void> {
      await findClosed();
      lab.sweep(bench.isOwn);
      for (const name of existsSync(reposDir) ? readdirSync(reposDir) : []) {
        if (!lab.openRun(name)) rmSync(path.join(reposDir, name), { force: true, recursive: true });
      }
      const row = evaluations.list().find((item) => item.status === EvaluationStatus.RUNNING);
      const trial = row ? evaluations.next(row.id) : null;
      if (row && trial) lab.setTeam(row.variants[trial.variant]?.members ?? []);
      /** Before the engine goes on with the run, which asks at once how much is left. */
      if (row) launch(row);
      await lab.engine.recover();
      cases.recover();
    },

    async remove(id: string): Promise<Result<{ removed: true }>> {
      const [error] = open(id, (row) => row.status !== EvaluationStatus.RUNNING);
      if (error) return [error, null];
      const ids = evaluations.trials(id).map((trial) => trial.id);
      for (const trialId of ids) {
        const run = lab.openRun(trialId);
        if (run) await clear(run, path.join(reposDir, trialId));
      }
      lab.forget(ids);
      evaluations.remove(id);
      return [null, { removed: true }];
    },

    removeCase: cases.remove,

    resume(id: string, budgetUsd: number): Result<Evaluation> {
      const refused = busy();
      if (refused) return refused;
      const [error, row] = open(id, (item) => item.status === EvaluationStatus.STOPPED);
      if (error) return [error, null];
      if (!hasSameSources(row)) return refusal(i18next.t("errors:sourcesChanged"));
      evaluations.renew(id);
      const values = { budgetUsd, status: EvaluationStatus.RUNNING, stopDetail: "", stopReason: null };
      const saved = evaluations.update(id, values);
      launch(saved);
      return [null, toDto(saved)];
    },

    runDetails(runId: string): Result<RunDetails> {
      const [error, details] = lab.engine.details(runId);
      /** The repository of a trial is nowhere, so nothing in it may be linked to. */
      return error ? [error, null] : [null, { ...details, canApprove: false, repository: null }];
    },

    runDiff: (runId: string): Promise<Result<Array<FileChange>>> => lab.engine.diff(runId),

    runs: trialRuns,

    saveCase: (input: CaseInput) => cases.save(input),

    screen: lab.engine.screen,

    setCaseSet: cases.setSet,

    start,

    async stop(id: string): Promise<Result<Evaluation>> {
      const [error, row] = open(id, (item) => item.status === EvaluationStatus.RUNNING);
      if (error) return [error, null];
      const entry = active;
      entry?.controller.abort();
      await entry?.finished;
      /** It may have ended by itself while it was being stopped. */
      const current = evaluations.find(id) ?? row;
      if (current.status === EvaluationStatus.RUNNING) end(current, EvaluationStatus.STOPPED, StopReason.USER);
      return [null, toDto(evaluations.find(id) ?? current)];
    },

    subscribe: lab.engine.subscribe,

    transcript(runId: string, file: string): Result<string> {
      const name = path.basename(file);
      const target = path.join(lab.transcriptsDir, runId, name);
      const isKnown = trialOfRun(runId) !== null && name.endsWith(".jsonl") && existsSync(target);
      return isKnown
        ? [null, readFileSync(target, "utf8")]
        : refusal(i18next.t("errors:noTranscript"), ServiceErrorCode.NOT_FOUND);
    },

    undo,

    verdict(trialId: string, isAccepted: boolean | null): Result<Trial> {
      const trial = evaluations.findTrial(trialId);
      if (!trial?.runId) return refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
      return [null, toTrial(evaluations.updateTrial(trialId, { userVerdict: isAccepted }))];
    }
  };
}
