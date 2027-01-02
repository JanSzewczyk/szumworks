import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DISCOVERY_SKILLS, ROUTINE_ROLES, ROUTINE_SKILLS } from "@szumworks/shared/constants/routine";
import type { Result, ServiceError } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { FlowPlan } from "@szumworks/shared/schemas/flow";
import type { GateStep, Project } from "@szumworks/shared/schemas/project";
import { type AgentResult, AgentResultSchema, type Failure } from "@szumworks/shared/schemas/run";
import { RunFlow, RunStepKind, StepEach, StepGate } from "@szumworks/shared/types/flow";
import { StepStatus } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import {
  AgentStatus,
  FailureCode,
  FindingSeverity,
  RunEventKind,
  RunStatus,
  RunStepStatus
} from "@szumworks/shared/types/run";
import { Permission } from "@szumworks/shared/types/team";
import { flowStep } from "@szumworks/shared/utils/flow";
import { gateSteps, prepareSteps } from "@szumworks/shared/utils/gate-steps";
import { redactSecrets, shareableEnv } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import { z } from "zod";
import {
  type AgentEvent,
  type AgentOutcome,
  type AgentRunner,
  type AgentSpend,
  type AgentTool,
  appTool
} from "#adapters/agent-runner";
import type { CodeHost } from "#adapters/code-host";
import { sandboxWrapper, secretFolders } from "#adapters/command-sandbox";
import type { ProcessRegistry } from "#adapters/processes";
import { readToolPatches } from "#autonomy/tool-patch";
import type { TaskRepository } from "#board/repository";
import { type CommandResult, runCommand } from "#catalog/command";
import { runSteps } from "#catalog/gate";
import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import { type Box, ContainerError, type Containers } from "#container/containers";
import type { Evidence } from "#discovery/evidence";
import type { DiscoveryRepository } from "#discovery/repository";
import { createAccess, mayChange, PUBLISHING_REFUSED, publishes, toolsFor } from "#engine/access";
import { type RunningApp, startApp } from "#engine/app-browser";
import { auditRepository } from "#engine/audit";
import { withPositions } from "#engine/criteria";
import { agentEnv, emptyConfigDir, gateEnv } from "#engine/environment";
import { collectEvidence, evidenceNow, screenFile } from "#engine/evidence";
import { createFeatureSteps } from "#engine/feature-steps";
import {
  type Reporter,
  resolveFeatureStaff,
  resolveModulesStaff,
  resolveReporter,
  resolveTeam,
  type Staff,
  staffOfTeam,
  type TeamSources,
  type Worker
} from "#engine/members";
import {
  answerPrompt,
  answersText,
  buildPrompt,
  CONTINUE_PROMPT,
  fixesPrompt,
  instructionsFor,
  placeText,
  qaPrompt,
  RESULT_PROMPT,
  reviewPrompt,
  taskText,
  testsPrompt,
  verifyPrompt
} from "#engine/prompts";
import { pullRequestText } from "#engine/pull-request-text";
import { createReports, type ReportWork } from "#engine/reports";
import { lastOf, type RunRepository, type RunRow, type StepRow } from "#engine/repository";
import { dependenciesPrompt, devToolsPrompt } from "#engine/routine-prompts";
import { createSliceDocuments } from "#engine/slice-documents";
import {
  createWorktree,
  openWorktree,
  ownerOf,
  readPatch,
  readProjectRules,
  removeWorktree,
  resetWorktree,
  settleWorktree,
  squash,
  type Worktree,
  worktreeFolder
} from "#engine/worktree";
import type { RoutineRepository } from "#foreman/repository";
import { type Gh, repositorySlug } from "#scheduler/github";
import { DocumentName } from "#specs/documents";
import type { SpecRepository } from "#specs/repository";
import type { TeamRepository } from "#team/repository";

const FETCH_TIMEOUT_MS = 60_000;

/** Tries of one session when the connection or Claude's servers fail. */
const MAX_TRIES = 3;

/** When Claude does not say when the limit ends. */
const UNKNOWN_LIMIT_MS = 30 * 60_000;
/** Limits end on the minute and clocks differ. */
const LIMIT_MARGIN_MS = 60_000;

/** How soon publishing is tried again while GitHub is away. */
const GITHUB_RETRY_MS = 2 * 60_000;

/** A session that continues after an answer still gets a moment to finish. */
const SHORTEST_PART_MS = 60_000;

/** What a member of a contained run calls its shell. */
const RUN_TOOL = "run";
const TOOL_COMMAND_MS = 15 * 60_000;
const MAX_CHANGES = 100_000;

const MAX_EVENT_TEXT = 4000;
const MAX_DETAIL = 2000;

/** Claude Code knows no newer draft. */
function outputSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
}

export type StepEnd =
  /** The flow goes on, whether the step passed or found something to repair. */
  | { kind: "passed" | "failed" | "skipped"; values?: Partial<StepRow> }
  | { kind: "blocked"; failure: Failure; values?: Partial<StepRow> }
  /** Goes on with the same step after an answer, a renewed limit or when GitHub is back. */
  | { kind: "waiting"; status: RunRow["status"]; resumeAt?: Date; values?: Partial<StepRow> }
  | { kind: "interrupted" };

export type StepOptions = {
  agents: AgentRunner;
  catalog(): AgentCatalog;
  claudeDir: string;
  codeHost: CodeHost;
  /** Needed for runs marked as contained. Without it such a run does not go on. */
  containers?: Pick<Containers, "open">;
  dataDir: string;
  /** Reads GitHub for the routines, because their members cannot. */
  gh: Gh;
  /** Folders no session and no command of a run may read, besides the usual ones. */
  hidden?(): ReadonlyArray<string>;
  /** Port of the app, closed to the commands of a run. */
  port: number;
  processes?: ProcessRegistry;
  projects: CatalogRepository;
  discovery: DiscoveryRepository;
  routines: RoutineRepository;
  runs: RunRepository;
  specs: SpecRepository;
  tasks: TaskRepository;
  team: Pick<TeamRepository, "team">;
  transcriptsDir: string;
  worktreesDir: string;
  now?(): Date;
  retryDelayMs?: number;
};

export type StepContext = {
  run: RunRow;
  step: StepRow;
  /** The steps before this one. */
  history: ReadonlyArray<StepRow>;
  /** The step goes on after a pause instead of starting. */
  isContinued: boolean;
  signal: AbortSignal;
};

function blocked(code: FailureCode, detail = "", values?: Partial<StepRow>): StepEnd {
  return { failure: { code, detail: detail.slice(-MAX_DETAIL) }, kind: "blocked", ...(values ? { values } : {}) };
}

/** The module a step works in, or `null` for the whole project or all modules of the run. */
function moduleOf({ run, step }: Pick<StepContext, "run" | "step">): string | null {
  return step.modulePath ?? run.modulePath;
}

/** Folders a step may change. */
function foldersOf(context: Pick<StepContext, "run" | "step">): Array<string> {
  const modulePath = moduleOf(context);
  if (modulePath !== null) return [modulePath];
  return context.run.modulePaths.length > 0 ? context.run.modulePaths : ["."];
}

/** Found something to repair, and was not just cut short. */
function hasObjected({ failure, status }: StepRow): boolean {
  return status === RunStepStatus.FAILED && !failure;
}

/** Kinds whose verdicts are heard out together. */
const VERDICTS: ReadonlyArray<RunStepKind> = [RunStepKind.VERIFY, RunStepKind.REVIEW, RunStepKind.QA];

const UNKNOWN_PART = "unknown";

/** Who claims something about a criterion without having written the change. */
const WITNESSES = new Set<RunStepKind>([RunStepKind.TESTS, ...VERDICTS]);

function spendOf(step: StepRow): AgentSpend {
  return {
    costUsd: step.costUsd,
    tokens: {
      cacheRead: step.cacheReadTokens,
      cacheWrite: step.cacheWriteTokens,
      input: step.inputTokens,
      output: step.outputTokens
    },
    turns: step.turns
  };
}

function spendValues({ costUsd, tokens, turns }: AgentSpend): Partial<StepRow> {
  return {
    cacheReadTokens: tokens.cacheRead,
    cacheWriteTokens: tokens.cacheWrite,
    costUsd,
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    turns
  };
}

/** The part of a tool call worth a line in the log. */
function summaryOf(input: Record<string, unknown>): string {
  const value = input.file_path ?? input.pattern ?? input.skill ?? input.command ?? "";
  return String(value);
}

function parseResult<T extends AgentResult>(schema: z.ZodType<T>, output: unknown): T | null {
  const parsed = schema.safeParse(output);
  if (!parsed.success) return null;
  const { question, status } = parsed.data;
  return status === AgentStatus.QUESTION && !question?.trim() ? null : parsed.data;
}

function isAccepted(result: AgentResult): boolean {
  return (
    result.findings.every((finding) => finding.severity !== FindingSeverity.BLOCKING) &&
    result.criteria.every((criterion) => criterion.met)
  );
}

/** Carries out one step of a run at a time. What comes next is not decided here. */
export function createStepRunner(options: StepOptions) {
  const { agents, codeHost, dataDir, projects, runs, specs, tasks, transcriptsDir, worktreesDir } = options;
  const { hidden = () => [], now = () => new Date(), processes, retryDelayMs = 10_000 } = options;
  const emptyDir = emptyConfigDir(dataDir);
  const reports = createReports(options);
  const documents = createSliceDocuments({ runs, specs, tasks });
  /** Steps that run at the same time share the checkout, which is made once. */
  const checkouts = new Map<string, ReturnType<typeof checkout>>();
  const boxes = new Map<string, Box>();
  /** Steps whose session wanted a command while Docker was gone. */
  const lostContainers = new Map<string, ContainerError>();

  function projectOf(run: RunRow): Project {
    const [error, project] = projects.find(run.projectId);
    if (error) throw error;
    return project;
  }

  function sourcesFor(
    project: Project,
    modulePath: string | null,
    memberId: string | null
  ): Result<Omit<TeamSources, "flow">> {
    const catalog = options.catalog();
    const [error, members] = options.team.team(project, catalog);
    if (error) return [error, null];
    const { claudeDir } = options;
    return [null, { catalog, claudeDir, memberId, members, modulePath, project, sdk: agents.version }];
  }

  function teamFor(
    project: Project,
    {
      flow,
      flowPlan,
      memberId,
      modulePath,
      modulePaths
    }: {
      flow: RunFlow;
      flowPlan: FlowPlan | null;
      memberId: string | null;
      modulePath: string | null;
      modulePaths: ReadonlyArray<string>;
    }
  ): Result<Staff> {
    const [error, found] = sourcesFor(project, modulePath, memberId);
    if (error) return [error, null];
    const sources = { ...found, flow: { flow, flowPlan } };
    if (flow === RunFlow.FEATURE) return resolveFeatureStaff(sources);
    if (flow === RunFlow.MODULES) return resolveModulesStaff(sources, modulePaths);
    const [teamError, team] =
      flow === RunFlow.TASK ? resolveTeam(sources) : resolveTeam({ ...sources, isRoutine: true }, ROUTINE_SKILLS[flow]);
    return teamError ? [teamError, null] : [null, staffOfTeam(team)];
  }

  function staffOf(run: RunRow, project: Project): Result<Staff> {
    const { flow, flowPlan, modulePath, modulePaths } = run;
    return teamFor(project, { flow, flowPlan, memberId: run.task.memberId ?? null, modulePath, modulePaths });
  }

  function reporterFor(project: Project, kind: RoutineKind, memberId: string | null): Result<Reporter> {
    const [error, sources] = sourcesFor(project, null, memberId);
    return error
      ? [error, null]
      : resolveReporter({ ...sources, flow: { flow: kind } }, ROUTINE_ROLES[kind], {
          optional: kind === RoutineKind.DISCOVERY ? DISCOVERY_SKILLS : [],
          skill: ROUTINE_SKILLS[kind]
        });
  }

  function wrapperFor(project: Project, folder: string): Array<string> {
    return sandboxWrapper(
      { dataDir, hidden: hidden(), project: project.path, worktree: folder },
      { port: options.port }
    );
  }

  /** The place for commands of a contained step, made with the first one and closed with the step. */
  function boxFor({ run, step }: Pick<StepContext, "run" | "step">, { folder }: Worktree): Box {
    const known = boxes.get(step.id);
    if (known) return known;
    if (!options.containers) throw new ContainerError("");
    const box = options.containers.open({ folder, runId: run.id });
    boxes.set(step.id, box);
    return box;
  }

  /** Runs one command where the run's commands belong. There is no way from a container back to this computer. */
  function execute(
    context: Pick<StepContext, "run" | "signal" | "step">,
    project: Project,
    tree: Worktree,
    command: string,
    {
      cwd,
      env,
      files = [],
      timeoutMs
    }: { cwd: string; env: Record<string, string>; files?: Array<string>; timeoutMs: number }
  ): Promise<CommandResult> {
    const { run, signal } = context;
    if (run.isContained) {
      return boxFor(context, tree).run(command, { cwd, env, files, processes, signal, timeoutMs });
    }
    return runCommand(command, {
      cwd,
      env: { ...gateEnv(process.env, env, emptyDir) },
      processes,
      signal,
      timeoutMs,
      wrapper: wrapperFor(project, tree.folder)
    });
  }

  /** Runs commands of the project, saving and reporting each as it ends. */
  async function runCommands(
    { run, signal, step }: Pick<StepContext, "run" | "signal" | "step">,
    project: Project,
    tree: Worktree,
    steps: Array<GateStep>,
    prepared: boolean
  ): Promise<void> {
    let reported = 0;
    function report(): void {
      for (const current of steps.slice(reported)) {
        if (current.status === StepStatus.RUNNING || current.status === StepStatus.PENDING) break;
        reported += 1;
        current.output = redactSecrets(current.output, project.env);
        if (current.status === StepStatus.SKIPPED) continue;
        runs.addEvent({
          command: current.command,
          durationMs: current.durationMs,
          exitCode: current.exitCode,
          kind: RunEventKind.COMMAND,
          runId: run.id,
          stepId: step.id,
          text: current.status === StepStatus.FAILED ? current.output.slice(-MAX_EVENT_TEXT) : ""
        });
      }
      runs.updateStep(step.id, { gate: steps });
    }
    await runSteps(steps, {
      commit: run.headCommit,
      env: project.env,
      execute: (command, { cwd, timeoutMs }) =>
        execute({ run, signal, step }, project, tree, command, { cwd, env: project.env, timeoutMs }),
      folder: tree.folder,
      onChange: report,
      prepared,
      signal
    });
    report();
  }

  function installsNothing(flow: RunFlow): boolean {
    return flow === RunFlow.FEATURE || !flowStep({ flow }, RunStepKind.PREPARE);
  }

  function failureOf(steps: ReadonlyArray<GateStep>): GateStep | undefined {
    return steps.find((item) => item.status === StepStatus.FAILED);
  }

  /** The run's checkout; one that is gone is made again from the saved commit. */
  async function checkout(
    context: StepContext,
    project: Project
  ): Promise<{ tree: Worktree; isNew: boolean } | StepEnd> {
    const { run } = context;
    const folder = worktreeFolder(worktreesDir, run.id);
    const [openError, open] = await openWorktree(project.path, folder);
    if (!openError) return { isNew: false, tree: open };
    const [error, tree] = await createWorktree(project.path, folder, { branch: run.branch, commit: run.headCommit });
    if (error) return blocked(FailureCode.WORKTREE_FAILED, error.message);
    /** A flow that only reads needs nothing installed. */
    const steps = installsNothing(run.flow) ? [] : prepareSteps(project);
    try {
      await runCommands(context, project, tree, steps, true);
    } catch (runError) {
      await removeWorktree(project.path, folder, run.branch);
      throw runError;
    }
    if (context.signal.aborted) {
      /** Left as it is, it would look ready the next time. */
      await removeWorktree(project.path, folder, run.branch);
      return { kind: "interrupted" };
    }
    const failed = failureOf(steps);
    return failed ? blocked(FailureCode.PREPARE_FAILED, failed.output) : { isNew: true, tree };
  }

  async function prepare(context: StepContext, project: Project): Promise<StepEnd> {
    const { run, step } = context;
    /** Without a network the run starts from the state fetched last. */
    await git(project.path, ["fetch", "--quiet", "--no-tags", "origin", project.mainBranch], FETCH_TIMEOUT_MS);
    const [branchError, revision] = await resolveBranch(project.path, project.mainBranch);
    if (branchError) return blocked(FailureCode.WORKTREE_FAILED, branchError.message);
    const { commit } = revision;
    const saved = runs.update(run.id, { baseCommit: commit, baseRef: revision.ref, headCommit: commit });
    runs.updateStep(step.id, { startCommit: commit });
    const folder = worktreeFolder(worktreesDir, run.id);
    const [error, tree] = await createWorktree(project.path, folder, { branch: run.branch, commit });
    if (error) return blocked(FailureCode.WORKTREE_FAILED, error.message);
    const steps = installsNothing(run.flow) ? [] : prepareSteps(project);
    await runCommands({ ...context, run: saved }, project, tree, steps, true);
    /** Commands that were skipped have prepared nothing. */
    if (context.signal.aborted) return { kind: "interrupted" };
    const failed = failureOf(steps);
    return failed
      ? blocked(FailureCode.PREPARE_FAILED, failed.output)
      : { kind: "passed", values: { endCommit: commit } };
  }

  async function check(context: StepContext, project: Project, tree: Worktree): Promise<StepEnd> {
    const { run, step } = context;
    const isBaseline = step.kind === RunStepKind.BASELINE;
    const isWhole = step.kind === RunStepKind.GATE;
    /**
     * Ignored files are not in the diff the user approves, so the whole change must pass without what was left in
     * them. The checks of one module only say whether the next one may start.
     */
    const preparation = isWhole ? prepareSteps(project) : [];
    const [resetError] = await resetWorktree(tree, run.headCommit, { all: isWhole });
    if (resetError) return blocked(FailureCode.WORKTREE_FAILED, resetError.message);
    const own = gateSteps(project).filter((item) => step.modulePath === null || item.module === step.modulePath);
    if (step.modulePath !== null && own.length === 0) {
      return { kind: "skipped", values: { endCommit: run.headCommit } };
    }
    const steps = [...preparation, ...own];
    await runCommands(context, project, tree, steps, preparation.length > 0);
    const isGreen = steps.length > preparation.length && steps.every((item) => item.status === StepStatus.PASSED);
    const values = { endCommit: run.headCommit };
    if (isGreen && isBaseline) {
      const [writeError, commit] = await documents.write(run, tree);
      return writeError
        ? blocked(FailureCode.WORKTREE_FAILED, writeError.message)
        : { kind: "passed", values: { endCommit: commit } };
    }
    if (isGreen && isWhole) {
      const patches = await readToolPatches(tree.folder, run.baseCommit, run.headCommit);
      runs.update(run.id, { isToolPatch: patches !== null });
    }
    if (isGreen) return { kind: "passed", values };
    const failed = failureOf(steps);
    return isBaseline ? blocked(FailureCode.BASELINE_RED, failed?.output, values) : { kind: "failed", values };
  }

  /** What a step of a change in several modules knows besides the task. */
  function placeOf({ run, step }: StepContext): string {
    if (run.flow !== RunFlow.MODULES) return "";
    const { parentId, parts } = run.task;
    const wanted = new Set<string>([
      DocumentName.SPEC,
      DocumentName.PLAN,
      ...(step.kind === RunStepKind.VERIFY ? [DocumentName.TASKS] : [])
    ]);
    return placeText({
      brief: parts?.find((part) => part.modulePath === step.modulePath)?.brief ?? "",
      documents: parentId ? specs.latest(parentId).filter((document) => wanted.has(document.name)) : [],
      folder: documents.folderOf(run),
      modulePath: step.modulePath,
      modulePaths: run.modulePaths
    });
  }

  /** What has to be repaired: everything that was found together with what sent the change back. */
  function fixesFor(context: StepContext, project: Project): string {
    const { history, run, step } = context;
    const { modulePath } = step;
    function isHere(path: string | null): boolean {
      if (path === null || modulePath === null) return true;
      const owner = ownerOf(path, run.modulePaths);
      return owner === null || owner === modulePath;
    }
    const cause = history.findLast(
      (item) => hasObjected(item) && (item.modulePath === null || item.modulePath === modulePath)
    );
    const isGate = cause?.kind === RunStepKind.GATE || cause?.kind === RunStepKind.MODULE_GATE;
    const gates = history.filter((item) => item.gate && (item.modulePath === null || item.modulePath === modulePath));
    const red = isGate ? cause : gates.findLast((item) => item.kind !== RunStepKind.BASELINE);
    /** The last round of verdicts, which is the one the user saw when it is them who sent it back. */
    const judged = isGate ? [] : history.filter((item) => VERDICTS.includes(item.kind) && item.result);
    const reviewed = judged.filter((item) => item.round === judged.at(-1)?.round).flatMap((item) => item.result ?? []);
    const tests = history.findLast((item) => item.kind === RunStepKind.TESTS && item.modulePath === modulePath);
    const findings =
      reviewed.length > 0
        ? reviewed.flatMap((result) => result.findings)
        : step.round === 1
          ? (tests?.result?.findings ?? [])
          : [];
    return fixesPrompt(
      { baseCommit: run.baseCommit, place: placeOf(context), questions: runs.questions(run.id), task: run.task },
      {
        env: project.env,
        findings: findings.filter((finding) => isHere(finding.file)),
        gate: red && hasObjected(red) ? (red.gate ?? []) : null,
        note: cause?.kind === RunStepKind.DECISION ? (runs.decisions(run.id).at(-1)?.reason ?? null) : null,
        unmet: reviewed.flatMap((result) => result.criteria).filter((item) => !item.met)
      }
    );
  }

  async function promptFor(
    context: StepContext,
    project: Project,
    tree: Worktree,
    app: RunningApp | { reason: string } | null
  ): Promise<string> {
    const { history, run, step } = context;
    const { baseCommit } = run;
    const work = { baseCommit, place: placeOf(context), questions: runs.questions(run.id), task: run.task };
    const gate = lastOf(history, RunStepKind.GATE)?.gate ?? [];
    function isTests(item: StepRow): boolean {
      return item.kind === RunStepKind.TESTS && item.modulePath === step.modulePath;
    }
    function isBuild(item: StepRow): boolean {
      return item.kind === RunStepKind.BUILD && item.modulePath === step.modulePath;
    }
    async function changed(): Promise<Array<string>> {
      const [, files] = await tree.git(["diff", "--name-only", baseCommit, "HEAD"]);
      const all = files?.split("\n").filter(Boolean) ?? [];
      const { modulePath } = step;
      return modulePath === null ? all : all.filter((file) => ownerOf(file, run.modulePaths) === modulePath);
    }
    async function diff(): Promise<string> {
      const [error, patch] = await readPatch(tree, baseCommit, run.headCommit);
      if (error) throw error;
      return patch;
    }
    switch (step.kind) {
      case RunStepKind.BUILD:
        if (run.flow === RunFlow.DEV_TOOLS) return devToolsPrompt(taskText(run.task), answersText(work.questions));
        return run.flow === RunFlow.DEPENDENCIES
          ? dependenciesPrompt(taskText(run.task), answersText(work.questions))
          : buildPrompt(work, { hasTests: history.some((item) => isTests(item) && item.changedFiles.length > 0) });
      case RunStepKind.TESTS:
        return testsPrompt(work, history.some(isBuild) ? await changed() : null);
      case RunStepKind.VERIFY:
        return verifyPrompt(work, { diff: await diff(), env: project.env, gate });
      case RunStepKind.QA:
        return qaPrompt(work, { app: app ?? { reason: "" }, changedFiles: await changed() });
      case RunStepKind.REVIEW: {
        const findings = history
          .filter((item) => item.kind === RunStepKind.TESTS)
          .flatMap((item) => item.result?.findings ?? []);
        return reviewPrompt(work, { diff: await diff(), env: project.env, findings, gate });
      }
      default:
        return fixesFor(context, project);
    }
  }

  /** Where the checkout is on this computer is nobody's business in a pull request. */
  function withoutFolder(text: string, { folder }: Worktree): string {
    return text.replaceAll(`${folder}/`, "").replaceAll(folder, ".");
  }

  /** A text as it goes into the log: paths as the project knows them, and no secrets. */
  function cleaner(project: Project, tree: Worktree): (text: string) => string {
    return (text) => redactSecrets(withoutFolder(text, tree), project.env).slice(0, MAX_EVENT_TEXT);
  }

  /** Writes what a session does into the log while it does it. */
  function eventWriter({ run, step }: StepContext, project: Project, tree: Worktree) {
    const open = new Map<string, { id: number; startedAt: number; isCommand: boolean }>();
    const clean = cleaner(project, tree);
    return (event: AgentEvent): void => {
      const common = { runId: run.id, stepId: step.id };
      if (event.type === "text") {
        runs.addEvent({ ...common, kind: RunEventKind.MESSAGE, text: clean(event.text) });
      } else if (event.type === "refused") {
        runs.addEvent({ ...common, kind: RunEventKind.REFUSED, text: clean(event.reason), tool: event.tool });
      } else if (event.type === "tool-start") {
        const isCommand = event.tool === "Bash" || event.tool === appTool(RUN_TOOL);
        const summary = clean(summaryOf(event.input));
        const id = runs.addEvent(
          isCommand
            ? { ...common, command: summary, kind: RunEventKind.COMMAND, text: "", tool: event.tool }
            : { ...common, kind: RunEventKind.TOOL, text: summary, tool: event.tool }
        );
        open.set(event.id, { id, isCommand, startedAt: Date.now() });
      } else {
        const started = open.get(event.id);
        if (!started) return;
        open.delete(event.id);
        const exitCode = event.isError ? Number(/exit code (\d+)/i.exec(event.output)?.[1] ?? 1) : 0;
        runs.finishEvent(started.id, {
          durationMs: Date.now() - started.startedAt,
          exitCode,
          ...(started.isCommand ? { text: clean(event.output) } : {})
        });
      }
    };
  }

  type Ended<T extends AgentResult = AgentResult> = { result: T } | { end: StepEnd };

  /** A member that is a command: its exit code is its result. */
  async function runShellMember(
    { run, step, signal }: StepContext,
    project: Project,
    tree: Worktree,
    { command, prompt, worker }: { command: string; prompt: string; worker: Worker }
  ): Promise<Ended> {
    const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-")));
    try {
      const file = path.join(folder, "task.md");
      writeFileSync(file, prompt, { mode: 0o600 });
      const { durationMs, exitCode, output } = await execute({ run, signal, step }, project, tree, command, {
        cwd: path.join(tree.folder, moduleOf({ run, step }) ?? "."),
        env: { ...project.env, SZUMWORKS_STEP: step.kind, SZUMWORKS_TASK_FILE: file },
        files: [file],
        timeoutMs: worker.limits.timeoutMinutes * 60_000
      });
      const notes = redactSecrets(output, project.env).trim().slice(-MAX_EVENT_TEXT);
      runs.addEvent({
        command,
        durationMs,
        exitCode,
        kind: RunEventKind.COMMAND,
        runId: run.id,
        stepId: step.id,
        text: notes
      });
      const result: AgentResult = {
        changedFiles: [],
        criteria: [],
        findings: [],
        notes,
        question: null,
        status: AgentStatus.DONE
      };
      if (exitCode === 0) return { result };
      /** A review that exits with an error has an objection; any other work has failed. */
      return VERDICTS.includes(step.kind) && exitCode !== null
        ? {
            result: {
              ...result,
              findings: [{ file: null, line: null, severity: FindingSeverity.BLOCKING, text: notes }]
            }
          }
        : { end: blocked(FailureCode.AGENT_FAILED, notes) };
    } finally {
      rmSync(folder, { force: true, recursive: true });
    }
  }

  function endOf(outcome: AgentOutcome): StepEnd {
    const { end } = outcome;
    switch (end.kind) {
      case "limit": {
        const code = { cost: FailureCode.COST_LIMIT, time: FailureCode.TIME_LIMIT, turns: FailureCode.TURN_LIMIT };
        return blocked(code[end.limit]);
      }
      case "usage-limit": {
        const until = end.resetsAt?.getTime() ?? now().getTime() + UNKNOWN_LIMIT_MS;
        const resumeAt = new Date(Math.max(until, now().getTime()) + LIMIT_MARGIN_MS);
        return { kind: "waiting", resumeAt, status: RunStatus.WAITING_LIMIT };
      }
      case "plugins-missing":
        return blocked(FailureCode.PLUGIN_MISSING, end.names.join(", "));
      case "signed-out":
        return blocked(FailureCode.SIGNED_OUT, end.detail);
      case "stopped":
        return { kind: "interrupted" };
      case "no-result":
        return blocked(FailureCode.INVALID_RESULT, end.detail);
      case "failed":
        return blocked(FailureCode.AGENT_FAILED, end.detail);
      default:
        return blocked(FailureCode.INVALID_RESULT);
    }
  }

  /** What stands in for a shell in a contained run. Who may not run commands can still read the change. */
  function containerTools(
    context: StepContext,
    project: Project,
    tree: Worktree,
    { permissions }: Worker
  ): Array<AgentTool> {
    const { run } = context;
    const command: AgentTool = {
      description:
        "Runs one shell command in a new container that holds only this checkout, and returns its output. Programs do not go on after it.",
      input: {
        command: z.string().min(1),
        folder: z.string().optional().describe("Folder of the checkout to run it in, the root by default.")
      },
      name: RUN_TOOL,
      async run(input) {
        const line = String(input.command);
        if (publishes(line)) return { isError: true, text: PUBLISHING_REFUSED };
        const cwd = path.join(tree.folder, path.posix.normalize(`/${String(input.folder ?? ".")}`));
        const env = shareableEnv(project.env);
        try {
          const ended = await execute(context, project, tree, line, { cwd, env, timeoutMs: TOOL_COMMAND_MS });
          const output = ended.output.trim();
          if (ended.exitCode === 0) return { text: output || "Done, without output." };
          return { isError: true, text: `Exit code ${ended.exitCode ?? 1}\n${output}` };
        } catch (error) {
          if (!(error instanceof ContainerError)) throw error;
          lostContainers.set(context.step.id, error);
          return { isError: true, text: "No command can run now. Finish with the status `blocked`." };
        }
      }
    };
    const changes: AgentTool = {
      description: "Returns what this run has changed so far, or only the change of one file.",
      input: { file: z.string().optional().describe("Path in the checkout. Without it, a list of all changed files.") },
      name: "changes",
      async run({ file }) {
        const what = file === undefined ? ["--stat=160"] : ["--", `:(literal)${String(file)}`];
        const safe = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", run.baseCommit];
        const [error, output] = await tree.git([...safe, ...what]);
        return error ? { isError: true, text: error.message } : { text: output.slice(0, MAX_CHANGES) || "No changes." };
      }
    };
    return permissions.includes(Permission.RUN_COMMANDS) ? [command, changes] : [changes];
  }

  async function runSession<T extends AgentResult>(
    context: StepContext,
    project: Project,
    tree: Worktree,
    work: { appTools?: ReadonlyArray<AgentTool>; prompt: string; schema: z.ZodType<T>; worker: Worker }
  ): Promise<Ended<T>> {
    /** The sandbox keeps the user's own npm cache read-only, and without one npm fails. */
    const npmCache = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-npm-")));
    try {
      const ended = await converse(context, project, tree, { ...work, npmCache });
      /** Work whose commands could not run is not taken for finished, whatever the session says. */
      const lost = lostContainers.get(context.step.id);
      if (lost && !context.signal.aborted) throw lost;
      return ended;
    } finally {
      lostContainers.delete(context.step.id);
      rmSync(npmCache, { force: true, recursive: true });
    }
  }

  async function converse<T extends AgentResult>(
    context: StepContext,
    project: Project,
    tree: Worktree,
    {
      appTools: givenTools = [],
      npmCache,
      prompt: firstPrompt,
      schema,
      worker
    }: {
      appTools?: ReadonlyArray<AgentTool>;
      npmCache: string;
      prompt: string;
      schema: z.ZodType<T>;
      worker: Worker;
    }
  ): Promise<Ended<T>> {
    const { run, signal, step } = context;
    const folders = foldersOf(context);
    const modulePath = moduleOf(context);
    const rules = await readProjectRules(tree, run.baseCommit, modulePath === null ? run.modulePaths : [modulePath]);
    const closed = documents.folderOf(run);
    const isReport = step.kind === RunStepKind.REPORT;
    const { isContained } = run;
    const language = i18next.language;
    const instructions = instructionsFor(worker, { folders, isContained, isReport, language, project, rules });
    /** The session itself stays on this computer, where the user is signed in, and has no shell here. */
    const permissions = isContained
      ? worker.permissions.filter((item) => item !== Permission.RUN_COMMANDS)
      : worker.permissions;
    const appTools = isContained ? [...givenTools, ...containerTools(context, project, tree, worker)] : givenTools;
    const access = createAccess({
      appTools: appTools.map((tool) => appTool(tool.name)),
      closed: closed === null ? [] : [closed],
      folders,
      permissions,
      readable: worker.readable,
      worktree: tree.folder
    });
    const transcriptPath = path.join(run.id, `${String(step.position).padStart(2, "0")}-${step.kind}.jsonl`);
    runs.updateStep(step.id, { transcriptPath });
    const onEvent = eventWriter(context, project, tree);
    const startedAt = Date.now();
    const timeLeft = worker.limits.timeoutMinutes * 60_000 - (step.durationMs ?? 0);

    let sessionId = context.isContinued ? step.sessionId : null;
    let spent = spendOf(step);
    let prompt = firstPrompt;
    let isResultAsked = false;
    for (let tries = 1; ; tries += 1) {
      const outcome = await agents.run({
        appTools,
        cwd: tree.folder,
        decide: access,
        env: { ...agentEnv(process.env, project.env, emptyDir), npm_config_cache: npmCache },
        instructions,
        limits: {
          maxCostUsd: worker.limits.maxCostUsd,
          maxTurns: worker.limits.maxTurns,
          timeoutMs: Math.max(SHORTEST_PART_MS, timeLeft - (Date.now() - startedAt))
        },
        model: worker.model,
        onEvent,
        onSession: (id) => runs.updateStep(step.id, { sessionId: id }),
        outputSchema: outputSchema(schema),
        plugins: worker.plugins,
        prompt,
        resume: sessionId === null ? null : { sessionId, spent },
        sandbox: {
          allowRead: [tree.folder, path.join(project.path, ".git"), ...worker.readable],
          allowWrite: [npmCache],
          denyRead: [dataDir, project.path, ...hidden(), ...secretFolders()],
          denyWrite: [".claude", ".env", ".env.local", ".git", ".github/workflows", ".mcp.json"].map((name) =>
            path.join(tree.folder, name)
          )
        },
        signal,
        skills: worker.skills,
        tools: toolsFor(permissions),
        transcriptFile: path.join(transcriptsDir, transcriptPath)
      });
      const hasWorked = outcome.spent.turns > spent.turns;
      spent = outcome.spent;
      runs.updateStep(step.id, { ...spendValues(spent), sessionId: outcome.sessionId });
      if (signal.aborted) return { end: { kind: "interrupted" } };

      const { end } = outcome;
      const result = end.kind === "result" ? parseResult(schema, end.output) : null;
      if (result) return { result };
      const isUnreadable = end.kind === "result" || end.kind === "no-result";
      if (isUnreadable && !isResultAsked && outcome.sessionId) {
        isResultAsked = true;
        sessionId = outcome.sessionId;
        prompt = RESULT_PROMPT;
        continue;
      }
      if (end.kind === "failed" && end.isTransient && tries < MAX_TRIES) {
        /** A session that had not said anything yet may not exist, so it starts over. */
        if (hasWorked && outcome.sessionId) {
          sessionId = outcome.sessionId;
          prompt = CONTINUE_PROMPT;
        }
        await delay(retryDelayMs * tries, undefined, { signal }).catch(() => undefined);
        continue;
      }
      return { end: endOf(outcome) };
    }
  }

  /** Who works on the step, written down before the work starts. */
  function assign({ run, step }: StepContext, worker: Worker, configVersionId: string): void {
    if (configVersionId !== run.configVersionId) runs.update(run.id, { configVersionId });
    runs.updateStep(step.id, {
      configVersionId,
      memberId: worker.id,
      memberName: worker.name,
      memberVersion: worker.version,
      model: worker.command === null ? worker.model : null,
      role: worker.role
    });
  }

  /** What the session hears first: its task, or why it goes on. */
  async function openingOf(
    { isContinued, run, step }: StepContext,
    first: () => string | Promise<string>
  ): Promise<string> {
    if (!(isContinued && step.sessionId !== null)) return first();
    const asked = runs.questions(run.id).findLast((item) => item.stepId === step.id);
    const isAnswered =
      asked?.answeredAt && step.finishedAt !== null && Date.parse(asked.answeredAt) >= step.finishedAt.getTime();
    return isAnswered ? answerPrompt(asked.question, asked.answer ?? "") : CONTINUE_PROMPT;
  }

  function redacted<T extends AgentResult>(schema: z.ZodType<T>, result: T, project: Project, tree: Worktree): T {
    return schema.parse(JSON.parse(redactSecrets(withoutFolder(JSON.stringify(result), tree), project.env)));
  }

  /** What ends a step before its work is looked at: a question to the user, or an agent that cannot do it. */
  function interruptionOf(step: StepRow, result: AgentResult): StepEnd | null {
    if (result.status === AgentStatus.QUESTION) {
      runs.addQuestion(step, result.question ?? "");
      return { kind: "waiting", status: RunStatus.WAITING_ANSWER, values: { result } };
    }
    return result.status === AgentStatus.BLOCKED ? blocked(FailureCode.AGENT_BLOCKED, result.notes, { result }) : null;
  }

  function reported(run: RunRow, step: StepRow, result: AgentResult): StepEnd {
    runs.addFindings(step, result.findings);
    return { kind: "passed", values: { endCommit: run.headCommit, result } };
  }

  /** The whole work of a routine that changes nothing. Its checkout goes with everything written there. */
  async function report(context: StepContext, project: Project, tree: Worktree, kind: RoutineKind): Promise<StepEnd> {
    const { run, step } = context;
    const [workerError, reporter] = reporterFor(project, kind, run.task.memberId ?? null);
    if (workerError) return blocked(FailureCode.TEAM_CHANGED, workerError.message);
    const { config, missing, worker } = reporter;
    assign(context, worker, runs.saveConfig(config));
    const scope = { appReason: null, project, run, tree, worker };
    if (kind === RoutineKind.DISCOVERY) return discover(context, scope, missing);
    const [sourceError, work] = await reports.work(kind, scope);
    if (sourceError) return blocked(FailureCode.GITHUB_FAILED, sourceError.message);
    if (work === null) return reported(run, step, emptyReport(i18next.t("routine:nothingNew")));
    return finishReport(context, scope, work, []);
  }

  /** The session of a report, and what becomes of its proposals. */
  async function finishReport(
    context: StepContext,
    { project, tree, worker }: { project: Project; tree: Worktree; worker: Worker },
    work: ReportWork,
    appTools: ReadonlyArray<AgentTool>
  ): Promise<StepEnd> {
    const { run, step } = context;
    const ended = await runSession(context, project, tree, {
      appTools,
      prompt: await openingOf(context, () => work.prompt),
      schema: work.schema,
      worker
    });
    if ("end" in ended) return ended.end;
    const { cards, ...result } = redacted(work.schema, ended.result, project, tree);
    const interruption = interruptionOf(step, result);
    if (interruption) return interruption;
    for (const text of work.save(run, cards, tree.folder)) tell(context, text);
    return reported(run, step, result);
  }

  /** Something the user should find in the log of the step. */
  function tell({ run, step }: StepContext, text: string): void {
    runs.addEvent({ kind: RunEventKind.MESSAGE, runId: run.id, stepId: step.id, text });
  }

  /** Looks at the running app with tools that only look, and at what the server has read. */
  async function discover(
    context: StepContext,
    scope: { project: Project; run: RunRow; tree: Worktree; worker: Worker },
    missingSkills: ReadonlyArray<string>
  ): Promise<StepEnd> {
    const { project, run, tree, worker } = scope;
    if (!reports.hasRoom(run.projectId)) {
      return reported(run, context.step, emptyReport(i18next.t("routine:proposalsWait")));
    }
    if (missingSkills.length > 0) tell(context, i18next.t("routine:skillsGone", { skills: missingSkills.join(", ") }));
    const app = await openApp(context, project, tree, worker, (evidence) => options.discovery.see(run, [evidence]));
    try {
      const appReason = "reason" in app ? app.reason : null;
      const work = await reports.discover({ ...scope, appReason, missingSkills }, (text) => tell(context, text));
      return await finishReport(context, scope, work, "tools" in app ? app.tools : []);
    } finally {
      if ("close" in app) await app.close();
    }
  }

  function emptyReport(notes: string): AgentResult {
    return {
      changedFiles: [],
      criteria: [],
      findings: [],
      notes,
      question: null,
      status: AgentStatus.DONE
    };
  }

  async function audit({ run, step }: StepContext, project: Project): Promise<StepEnd> {
    const slug = repositorySlug(project.remoteUrl);
    if (!slug) return blocked(FailureCode.GITHUB_FAILED, i18next.t("errors:noGithubRepository"));
    const [error, result] = await auditRepository(options.gh, slug);
    return error ? blocked(FailureCode.GITHUB_FAILED, error.message) : reported(run, step, result);
  }

  const feature = createFeatureSteps({
    async converse(context, { first, isOptional = false, schema, worker }) {
      const project = projectOf(context.run);
      const place = await openCheckout(context, project);
      if (!("tree" in place)) return { end: place };
      const ended = await runSession(context, project, place.tree, {
        prompt: await openingOf(context, first),
        schema,
        worker
      });
      if ("end" in ended) return ended;
      const result = redacted(schema, ended.result, project, place.tree);
      if (isOptional && result.status === AgentStatus.BLOCKED) return { result };
      const interruption = interruptionOf(context.step, AgentResultSchema.parse(result));
      return interruption ? { end: interruption } : { result };
    },
    now,
    runs,
    specs,
    tasks
  });

  async function prepareFeature(context: StepContext, project: Project, tree: Worktree): Promise<StepEnd> {
    const [staffError, staff] = staffOf(context.run, project);
    if (staffError) return blocked(FailureCode.TEAM_CHANGED, staffError.message);
    const worker = staff.workerFor(context.step);
    const isMembers = flowStep(context.run, context.step.kind)?.role !== null;
    if (worker && isMembers) assign(context, worker, runs.saveConfig(staff.config));
    return feature.perform(context, project, tree, staff);
  }

  /** The app for a QA member who may run it, or why there is none. */
  async function appFor(
    context: StepContext,
    project: Project,
    tree: Worktree,
    worker: Worker
  ): Promise<RunningApp | { reason: string }> {
    if (worker.permissions.includes(Permission.RUN_APP)) return openApp(context, project, tree, worker);
    const reason = i18next.t("errors:mayNotRunApp");
    tell(context, reason);
    return { reason };
  }

  /** With `onEvidence` the tools only look. A reason why there is no app is kept in the log for the user. */
  async function openApp(
    context: StepContext,
    project: Project,
    tree: Worktree,
    worker: Worker,
    onEvidence?: (evidence: Evidence) => void
  ): Promise<RunningApp | { reason: string }> {
    const { run, signal, step } = context;
    if (run.isContained) {
      const reason = i18next.t("errors:noAppInContainer");
      tell(context, reason);
      return { reason };
    }
    const folder = path.dirname(screenFile(transcriptsDir, run.id, ""));
    function nextScreen(): { id: string; file: string } {
      const own = existsSync(folder) ? readdirSync(folder).filter((name) => name.startsWith(`${step.position}-`)) : [];
      const id = `${step.position}-${own.length + 1}`;
      return { file: screenFile(transcriptsDir, run.id, id), id };
    }
    const app = await startApp({
      env: gateEnv(process.env, project.env, emptyDir),
      folder: tree.folder,
      nextScreen,
      onEvidence,
      processes,
      project,
      signal,
      timeoutMs: worker.limits.timeoutMinutes * 60_000,
      wrapper: wrapperFor(project, tree.folder)
    });
    if ("url" in app) return app;
    const reason = redactSecrets(app.reason, project.env);
    tell(context, reason);
    return { reason };
  }

  /** Nothing has changed in any module, and this was the last one that could. */
  function isUnchanged({ history, run, step }: StepContext, changed: ReadonlyArray<string>): boolean {
    if (step.kind !== RunStepKind.BUILD || changed.length > 0) return false;
    if (run.flow === RunFlow.TASK) return true;
    const isLast = step.modulePath === run.modulePaths.at(-1);
    return run.flow === RunFlow.MODULES && isLast && history.every((item) => item.changedFiles.length === 0);
  }

  async function work(context: StepContext, project: Project, tree: Worktree): Promise<StepEnd> {
    const { history, isContinued, run, step } = context;
    const [staffError, staff] = staffOf(run, project);
    if (staffError) return blocked(FailureCode.TEAM_CHANGED, staffError.message);
    const worker = staff.workerFor(step);
    const isForMember = flowStep(run, step.kind)?.each === StepEach.MEMBER;
    if (!worker && isForMember) return blocked(FailureCode.TEAM_CHANGED, i18next.t("errors:noReviewer"));
    /** There is nothing to test in a module the change left alone. */
    const build = history.findLast((item) => item.kind === RunStepKind.BUILD && item.modulePath === step.modulePath);
    const isIdle = step.kind === RunStepKind.TESTS && step.modulePath !== null && build?.changedFiles.length === 0;
    if (!worker || isIdle) return { kind: "skipped", values: { endCommit: run.headCommit } };
    assign(context, worker, runs.saveConfig(staff.config));

    if (!(isContinued && step.sessionId !== null)) {
      const [resetError] = await resetWorktree(tree, run.headCommit, { all: false });
      if (resetError) return blocked(FailureCode.WORKTREE_FAILED, resetError.message);
    }
    const app = step.kind === RunStepKind.QA ? await appFor(context, project, tree, worker) : null;
    const appTools = app && "tools" in app ? app.tools : [];
    let ended: Ended;
    try {
      const prompt = await openingOf(context, () => promptFor(context, project, tree, app));
      ended =
        worker.command === null
          ? await runSession(context, project, tree, { appTools, prompt, schema: AgentResultSchema, worker })
          : await runShellMember(context, project, tree, { command: worker.command, prompt, worker });
    } finally {
      if (app && "close" in app) await app.close();
    }
    if ("end" in ended) return ended.end;

    const result = withPositions(redacted(AgentResultSchema, ended.result, project, tree), run.task.criteria);
    const interruption = interruptionOf(step, result);
    if (interruption) return interruption;

    const closed = documents.folderOf(run);
    const rules = {
      closed: closed === null ? [] : [closed],
      folders: foldersOf(context),
      permissions: worker.permissions
    };
    const [settleError, settled] = await settleWorktree(tree, {
      allows: (file) => mayChange(file, rules),
      message: `${step.kind}: ${run.branch}`,
      start: run.headCommit
    });
    if (settleError) return blocked(FailureCode.WORKTREE_FAILED, settleError.message, { result });
    const values = {
      changedFiles: settled.changed,
      endCommit: settled.commit,
      result,
      revertedFiles: settled.reverted
    };
    /** A routine that finds everything up to date has done its work; a task has not. */
    if (isUnchanged(context, settled.changed)) {
      return blocked(FailureCode.NO_CHANGES, result.notes, { result, revertedFiles: settled.reverted });
    }
    if (!WITNESSES.has(step.kind)) return { kind: "passed", values };
    await collectEvidence({
      clean: cleaner(project, tree),
      commit: settled.commit,
      criteria: run.task.criteria.length,
      result,
      runs,
      step,
      transcriptsDir,
      tree
    });
    runs.addFindings(step, result.findings);
    const isVerdict = flowStep(run, step.kind)?.gate === StepGate.REVIEW;
    return { kind: isVerdict && !isAccepted(result) ? "failed" : "passed", values };
  }

  function awayOr(error: ServiceError): StepEnd {
    return error.isRetryable
      ? {
          kind: "waiting",
          resumeAt: new Date(now().getTime() + GITHUB_RETRY_MS),
          status: RunStatus.WAITING_GITHUB,
          values: { failure: { code: FailureCode.PUBLISH_FAILED, detail: error.message } }
        }
      : blocked(FailureCode.PUBLISH_FAILED, error.message);
  }

  /** Every part can be repeated: the commit is saved before it is pushed and an open pull request is found again. */
  async function publish({ run, history }: StepContext, project: Project, tree: Worktree): Promise<StepEnd> {
    const repository = repositorySlug(project.remoteUrl);
    if (!repository) return blocked(FailureCode.PUBLISH_FAILED, i18next.t("errors:noGithubRepository"));
    const evidence = evidenceNow(runs.evidence(run.id), { headCommit: run.headCommit, steps: history });
    const judged = history.filter((item) => VERDICTS.includes(item.kind) && item.result);
    const { body, title } = pullRequestText(run.task, {
      env: project.env,
      evidence,
      gate: lastOf(history, RunStepKind.GATE)?.gate ?? [],
      reviews: judged.filter((item) => item.round === judged.at(-1)?.round).flatMap((item) => item.result ?? [])
    });
    const [documentsError, head] = await documents.conclude(run, tree, { evidence, history });
    if (documentsError) return blocked(FailureCode.PUBLISH_FAILED, documentsError.message);

    let commit = run.publishedCommit;
    const isSame = commit !== null && !(await tree.git(["diff", "--quiet", commit, head]))[0];
    if (commit === null || !isSame) {
      /** A change sent back after publishing becomes a second commit, so nothing published is rewritten. */
      const base = commit ?? run.baseCommit;
      const [squashError, made] = await squash(tree, { base, head, message: title });
      if (squashError) return blocked(FailureCode.PUBLISH_FAILED, squashError.message);
      commit = made;
      const patches = await readToolPatches(tree.folder, run.baseCommit, commit);
      runs.update(run.id, { isToolPatch: patches !== null, publishedCommit: commit });
    }
    const [pushError] = await codeHost.push(project.path, commit, run.branch);
    if (pushError) return awayOr(pushError);
    const [openError, pull] = await codeHost.openPullRequest({
      base: project.mainBranch,
      body,
      branch: run.branch,
      repository,
      title
    });
    if (openError) return awayOr(openError);
    runs.update(run.id, { ci: pull.ci, prUrl: pull.url });
    return { kind: "waiting", status: RunStatus.PUBLISHED, values: { endCommit: run.headCommit, failure: null } };
  }

  function openCheckout(context: StepContext, project: Project): ReturnType<typeof checkout> {
    const { id } = context.run;
    const known = checkouts.get(id);
    if (known !== undefined) return known;
    const made = checkout(context, project).finally(() => checkouts.delete(id));
    checkouts.set(id, made);
    return made;
  }

  async function perform(context: StepContext): Promise<StepEnd> {
    try {
      return await performStep(context);
    } catch (error) {
      if (error instanceof ContainerError) return blocked(FailureCode.CONTAINER_MISSING, error.message);
      throw error;
    } finally {
      await boxes.get(context.step.id)?.close();
      boxes.delete(context.step.id);
    }
  }

  async function performStep(context: StepContext): Promise<StepEnd> {
    const project = projectOf(context.run);
    const { kind } = context.step;
    const { flow } = context.run;
    if (kind === RunStepKind.PREPARE) return prepare(context, project);
    if (flow === RunFlow.REPOSITORY) return audit(context, project);
    const place = await openCheckout(context, project);
    if (!("tree" in place)) return place;
    if (kind === RunStepKind.PUBLISH) return publish(context, project, place.tree);
    if (flowStep(context.run, kind)?.gate === StepGate.CHECKS) return check(context, project, place.tree);
    /** The session remembers changes that went with the old checkout, so the step starts over. */
    const isContinued = context.isContinued && !place.isNew;
    if (flow === RunFlow.FEATURE) return prepareFeature({ ...context, isContinued }, project, place.tree);
    return kind === RunStepKind.REPORT && flow !== RunFlow.TASK && flow !== RunFlow.MODULES
      ? report({ ...context, isContinued }, project, place.tree, flow)
      : work({ ...context, isContinued }, project, place.tree);
  }

  /** Members who share a step. When the team cannot do it, one share stands for that and says why. */
  function partsOf(run: RunRow, kind: RunStepKind): Array<string> {
    const [error, staff] = staffOf(run, projectOf(run));
    return error ? [UNKNOWN_PART] : staff.partsOf(kind);
  }

  /**
   * Modules the objections are about: the ones whose checks failed or whose files were named. An objection that
   * names nothing is about all of them. Modules a command makes from a changed one are made again.
   */
  function affectedBy(
    run: RunRow,
    objections: ReadonlyArray<Pick<StepRow, "gate" | "kind" | "result">>
  ): Array<string> {
    const project = projectOf(run);
    const [, staff] = staffOf(run, project);
    const places = objections.flatMap(({ gate, kind, result }) => {
      if (kind === RunStepKind.GATE) {
        const failed = gate?.filter((item) => item.status === StepStatus.FAILED) ?? [];
        return failed.length > 0 ? failed.map((item) => item.module) : [null];
      }
      const named = (result?.findings ?? [])
        .filter((finding) => finding.severity === FindingSeverity.BLOCKING)
        .map((finding) => (finding.file === null ? null : ownerOf(finding.file, run.modulePaths)));
      return named.length > 0 ? named : [null];
    });
    if (places.includes(null)) return [];
    const affected = new Set(places.filter((place) => place !== null));
    for (const path of run.modulePaths) {
      const needs = project.modules.find((module) => module.path === path)?.dependsOn ?? [];
      const developer = staff?.workerFor({ kind: RunStepKind.BUILD, modulePath: path, part: null });
      if (developer?.command && needs.some((item) => affected.has(item))) affected.add(path);
    }
    return [...affected];
  }

  return { affectedBy, partsOf, perform, reporterFor, teamFor };
}
