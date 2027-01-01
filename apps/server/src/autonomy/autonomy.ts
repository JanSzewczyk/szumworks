import { getLogger } from "@logtape/logtape";
import { AUTONOMY_CONDITIONS, DEFAULT_REQUIRED } from "@szumworks/shared/constants/autonomy";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import {
  type AutomaticMerge,
  type Autonomy,
  AutonomySwitchSchema,
  type ConditionState,
  type MergeFacts,
  type ProjectAutonomy,
  type ProjectAutonomyInput
} from "@szumworks/shared/schemas/autonomy";
import type { Project } from "@szumworks/shared/schemas/project";
import { AutonomyCondition, LoweredReason, MergeCheck } from "@szumworks/shared/types/autonomy";
import { RunStepKind, StepGate } from "@szumworks/shared/types/flow";
import { LineKind, ProjectStatus, StepStatus } from "@szumworks/shared/types/project";
import { CiState, DecisionKind, RunStepStatus } from "@szumworks/shared/types/run";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { flowStep } from "@szumworks/shared/utils/flow";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import i18next from "i18next";
import type { CodeHost, PullRequest } from "#adapters/code-host";
import { approvalsInRow } from "#autonomy/approvals";
import { readBranchRules, requiredChecks } from "#autonomy/protection";
import { readToolPatches } from "#autonomy/tool-patch";
import type { TaskRepository } from "#board/repository";
import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { automaticMerges, autonomy as autonomyTable, runDecisions, runs as runTable } from "#db/schema";
import type { RunRepository } from "#engine/repository";
import type { FactorySettings } from "#foreman/settings";
import { type Gh, repositorySlug } from "#scheduler/github";
import { loadFacts, VERDICTS } from "#statistics/facts";
import { createSettingsStore } from "#system/settings-store";

const log = getLogger(["app", "autonomy"]);

const SWITCH_KEY = "automatic-merging";
const FETCH_TIMEOUT_MS = 60_000;
const SHOWN_MERGES = 50;

type RunRow = typeof runTable.$inferSelect;
type AutonomyRow = typeof autonomyTable.$inferSelect;

/** What a change is merged on, or what is missing. `null` as the reason means it is simply not one for the factory. */
export type Judgement = { facts: MergeFacts } | { missing: string | null };

type Measured = {
  conditions: Array<ConditionState>;
  approvals: number;
  checks: Array<string>;
  mainCi: CiState;
  mainCommit: string | null;
};

export type AutonomyService = ReturnType<typeof createAutonomy>;

/**
 * Level 2: one class of change that the factory approves and merges by itself. Off until the user turns it on, twice:
 * for all projects and for the project. Everything it is decided on is read from GitHub, git and the database at that
 * moment, and nothing of it from what an agent said.
 */
export function createAutonomy(options: {
  codeHost: CodeHost;
  database: AppDatabase;
  factory: Pick<FactorySettings, "isEnabled">;
  gh: Gh;
  now?(): Date;
  projects: CatalogRepository;
  /** Asks now what became of these merged runs. */
  refresh(runIds: ReadonlyArray<string>): Promise<void>;
  runs: RunRepository;
  tasks: TaskRepository;
}) {
  const { codeHost, database, factory, gh, now = () => new Date(), projects, refresh, runs, tasks } = options;
  const { orm } = database;
  const settings = createSettingsStore(database);

  function isSwitchedOn(): boolean {
    return AutonomySwitchSchema.safeParse(settings.read(SWITCH_KEY)).data?.isAllowed ?? false;
  }

  function rowOf(projectId: string): AutonomyRow {
    return (
      orm.select().from(autonomyTable).where(eq(autonomyTable.projectId, projectId)).get() ?? {
        countFrom: null,
        isEnabled: false,
        loweredAt: null,
        loweredReason: null,
        loweredRunId: null,
        projectId,
        required: DEFAULT_REQUIRED
      }
    );
  }

  function save(row: AutonomyRow): void {
    orm.insert(autonomyTable).values(row).onConflictDoUpdate({ set: row, target: autonomyTable.projectId }).run();
  }

  /** Every switch over it, read at the moment of asking. Any of them off stops it. */
  function isAllowed(projectId: string): boolean {
    const [error, project] = projects.find(projectId);
    return !error && project.enabled && factory.isEnabled() && isSwitchedOn() && rowOf(projectId).isEnabled;
  }

  function lastMerge(projectId: string) {
    return orm
      .select()
      .from(automaticMerges)
      .where(and(eq(automaticMerges.projectId, projectId), isNotNull(automaticMerges.mergedAt)))
      .orderBy(desc(automaticMerges.mergedAt))
      .get();
  }

  /** The last one has to have ended well, and until that is known there is no next one. */
  async function previousState(projectId: string): Promise<ConditionState> {
    const condition = AutonomyCondition.PREVIOUS;
    const last = lastMerge(projectId);
    if (!last || last.loweredAt) return { condition, isMet: true, text: i18next.t("autonomy:previous.none") };
    await refresh([last.runId]);
    const outcome = runs.outcome(last.runId);
    const isGood = outcome?.ci === CiState.PASSED && !outcome.revertedAt && !outcome.bugAt;
    return { condition, isMet: isGood, text: i18next.t(isGood ? "autonomy:previous.good" : "autonomy:previous.open") };
  }

  async function measure(project: Project, required: number): Promise<Measured> {
    const slug = repositorySlug(project.remoteUrl);
    await git(project.path, ["fetch", "--quiet", "--no-tags", "origin", project.mainBranch], FETCH_TIMEOUT_MS);
    const [, revision] = await resolveBranch(project.path, project.mainBranch);
    const checks = slug ? requiredChecks(await readBranchRules(gh, slug, project.mainBranch)) : [];
    const [, mainCi] = slug && revision ? await codeHost.commitCi(slug, revision.commit) : [null, null];
    /** First, because it can lower the level and start the count again. */
    const previous = await previousState(project.id);
    const approvals = approvalsInRow(loadFacts(database).all, project.id, rowOf(project.id).countFrom);
    const { mainBranch: branch } = project;
    const states: Record<AutonomyCondition, Omit<ConditionState, "condition">> = {
      [AutonomyCondition.APPROVALS]: {
        isMet: approvals >= required,
        text: i18next.t("autonomy:approvals", { approvals, required })
      },
      [AutonomyCondition.GATE]: {
        isMet: project.status === ProjectStatus.READY,
        text: i18next.t(project.status === ProjectStatus.READY ? "autonomy:gate.green" : "autonomy:gate.notGreen")
      },
      [AutonomyCondition.MAIN_CI]: {
        isMet: mainCi === CiState.PASSED,
        text: i18next.t(`autonomy:mainCi.${mainCi ?? "unknown"}`, { branch })
      },
      [AutonomyCondition.PREVIOUS]: previous,
      [AutonomyCondition.PROTECTION]: {
        isMet: checks.length > 0,
        text:
          checks.length > 0
            ? i18next.t("autonomy:protection.on", { branch, checks: checks.join(", ") })
            : i18next.t("autonomy:protection.off", { branch })
      }
    };
    return {
      approvals,
      checks,
      conditions: AUTONOMY_CONDITIONS.map((condition) => ({ ...states[condition], condition })),
      mainCi: mainCi ?? CiState.NONE,
      mainCommit: revision?.commit ?? null
    };
  }

  function unmet({ conditions }: Measured): ConditionState | undefined {
    return conditions.find(({ isMet }) => !isMet);
  }

  /** A green gate on exactly this commit, with every command of it. */
  function greenGate({ headCommit, id }: RunRow): Array<string> | null {
    const gate = runs.steps(id).findLast((step) => step.kind === RunStepKind.GATE);
    const commands = gate?.gate ?? [];
    const isGreen =
      gate?.status === RunStepStatus.PASSED &&
      gate.endCommit === headCommit &&
      commands.length > 0 &&
      commands.every((command) => command.status === StepStatus.PASSED);
    return isGreen ? commands.map(({ command }) => command) : null;
  }

  /** At least one member whose objection would have stopped the change has looked at it and had none. */
  function wasReviewed(run: RunRow): boolean {
    const judged = runs.steps(run.id).filter((step) => VERDICTS.has(step.kind) && step.result);
    const last = judged.filter((step) => step.round === judged.at(-1)?.round);
    const isBinding = last.some((step) => flowStep(run, step.kind)?.gate === StepGate.REVIEW);
    return isBinding && last.every((step) => step.status === RunStepStatus.PASSED);
  }

  async function treeOf(project: Project, commit: string): Promise<string | null> {
    const [error, tree] = await git(project.path, ["rev-parse", "--verify", `${commit}^{tree}`]);
    return error ? null : tree.trim();
  }

  function missingCheck(check: MergeCheck): Judgement {
    return { missing: i18next.t(`autonomy:missing.${check}`) };
  }

  /**
   * Whether the factory may approve the change, or with its pull request, merge it. Everything is read again each time;
   * an earlier yes is worth nothing.
   */
  async function judge(run: RunRow, pull: PullRequest | null): Promise<Judgement> {
    const [projectError, project] = projects.find(run.projectId);
    if (projectError || !isAllowed(run.projectId)) return { missing: null };
    /** Once the user has said anything about a change, the rest of it is theirs too. */
    const decisions = runs.decisions(run.id);
    if (decisions.some((decision) => !decision.isAutomatic)) return { missing: null };
    const commit = pull ? run.publishedCommit : run.headCommit;
    if (pull && !(decisions.length > 0 && commit)) return { missing: null };
    const change = commit ? await readToolPatches(project.path, run.baseCommit, commit) : null;
    if (!(commit && change)) return pull ? missingCheck(MergeCheck.CLASS) : { missing: null };

    const gateCommands = greenGate(run);
    const isSameTree =
      commit === run.headCommit || (await treeOf(project, commit)) === (await treeOf(project, run.headCommit));
    if (!(gateCommands && isSameTree)) return missingCheck(MergeCheck.GATE);
    if (!wasReviewed(run)) return missingCheck(MergeCheck.REVIEW);
    if (pull) {
      if (pull.headCommit !== commit || pull.base !== project.mainBranch) return missingCheck(MergeCheck.COMMIT);
      if (pull.ci !== CiState.PASSED || !pull.isClean) return missingCheck(MergeCheck.CI);
    }
    const measured = await measure(project, rowOf(project.id).required);
    const condition = unmet(measured);
    if (condition) return { missing: condition.text };
    if (measured.mainCommit !== run.baseCommit) return missingCheck(MergeCheck.MAIN_MOVED);
    return {
      facts: {
        approvals: measured.approvals,
        baseCommit: run.baseCommit,
        ci: pull?.ci ?? CiState.NONE,
        commit,
        files: change.files,
        gateCommands,
        mainCi: measured.mainCi,
        packages: change.patches,
        protection: measured.checks.join(", "),
        required: rowOf(project.id).required
      }
    };
  }

  function merges(projectNames: ReadonlyMap<string, string>): Array<AutomaticMerge> {
    return orm
      .select({ merge: automaticMerges, run: runTable })
      .from(automaticMerges)
      .innerJoin(runTable, eq(runTable.id, automaticMerges.runId))
      .where(isNotNull(automaticMerges.mergedAt))
      .orderBy(desc(automaticMerges.mergedAt))
      .limit(SHOWN_MERGES)
      .all()
      .map(({ merge: { facts, mergedAt, projectId, runId }, run }) => ({
        facts,
        mergedAt: (mergedAt ?? run.updatedAt).toISOString(),
        projectId,
        projectName: projectNames.get(projectId) ?? run.projectName,
        runId,
        title: run.task.title
      }));
  }

  function toState(project: Project, { approvals, conditions }: Measured): ProjectAutonomy {
    const { isEnabled, loweredAt, loweredReason, loweredRunId, required } = rowOf(project.id);
    const lowered =
      loweredAt && loweredReason && loweredRunId
        ? { at: loweredAt.toISOString(), reason: loweredReason, runId: loweredRunId }
        : null;
    return { approvals, conditions, isEnabled, lowered, projectId: project.id, projectName: project.name, required };
  }

  async function state(): Promise<Result<Autonomy>> {
    const [error, all] = projects.list();
    if (error) return [error, null];
    try {
      const states = await Promise.all(
        all.map(async (project) => toState(project, await measure(project, rowOf(project.id).required)))
      );
      const names = new Map(all.map(({ id, name }) => [id, name]));
      return [null, { isAllowed: isSwitchedOn(), merges: merges(names), projects: states }];
    } catch (stateError) {
      return [categorizeServiceError(stateError, "Read autonomy"), null];
    }
  }

  function reasonOf(runId: string): LoweredReason | null {
    const outcome = runs.outcome(runId);
    if (outcome?.revertedAt) return LoweredReason.REVERTED;
    if (outcome?.bugAt) return LoweredReason.BUG;
    return outcome?.ci === CiState.FAILED ? LoweredReason.CI_RED : null;
  }

  return {
    /** Written right before GitHub is asked, in the same breath as the last look at the switches. */
    asked({ id: runId, projectId }: RunRow, facts: MergeFacts): void {
      const values = { askedAt: now(), facts, loweredAt: null, mergedAt: null, projectId, runId };
      orm
        .insert(automaticMerges)
        .values(values)
        .onConflictDoUpdate({ set: values, target: automaticMerges.runId })
        .run();
    },

    async configure(
      projectId: string,
      { isEnabled, required }: ProjectAutonomyInput
    ): Promise<Result<ProjectAutonomy>> {
      const [error, project] = projects.find(projectId);
      if (error) return [error, null];
      try {
        /** Off at once, whatever GitHub has to say. */
        if (!isEnabled) save({ ...rowOf(projectId), isEnabled: false, required });
        const measured = await measure(project, required);
        const condition = unmet(measured);
        if (isEnabled && condition) {
          const message = i18next.t("autonomy:refused", { reason: condition.text });
          return [new ServiceError(ServiceErrorCode.VALIDATION, message), null];
        }
        if (isEnabled) {
          save({
            ...rowOf(projectId),
            isEnabled: true,
            loweredAt: null,
            loweredReason: null,
            loweredRunId: null,
            required
          });
          log.info("Automatic merging turned on", { projectId, required });
        }
        return [null, toState(project, measured)];
      } catch (configureError) {
        return [categorizeServiceError(configureError, "Save autonomy"), null];
      }
    },

    /** The user merged it after all. */
    forget(runId: string): void {
      orm
        .delete(automaticMerges)
        .where(and(eq(automaticMerges.runId, runId), isNull(automaticMerges.mergedAt)))
        .run();
    },

    isAllowed,

    judge,

    /**
     * Takes the level away after a merge that turned out badly, with a card that says why: once for each merge, all of
     * it or nothing.
     */
    learned(runId: string): void {
      const merge = orm.select().from(automaticMerges).where(eq(automaticMerges.runId, runId)).get();
      const reason = merge?.mergedAt && !merge.loweredAt ? reasonOf(runId) : null;
      const run = runs.find(runId);
      if (!(merge && reason && run)) return;
      const at = now();
      orm.transaction(() => {
        save({
          ...rowOf(merge.projectId),
          countFrom: at,
          isEnabled: false,
          loweredAt: at,
          loweredReason: reason,
          loweredRunId: runId
        });
        orm.update(automaticMerges).set({ loweredAt: at }).where(eq(automaticMerges.runId, runId)).run();
        const packages = merge.facts.packages.map(({ from, name, to }) => `- ${name}: ${from} → ${to}`).join("\n");
        const note = runs.outcome(runId)?.bugNote ?? "";
        const [error] = tasks.create({
          criteria: [i18next.t("autonomy:card.criterion")],
          description: [
            i18next.t(`autonomy:card.reasons.${reason}`, { commit: merge.facts.commit.slice(0, 10) }),
            note,
            run.prUrl ?? "",
            packages,
            i18next.t("autonomy:card.next", { required: rowOf(merge.projectId).required })
          ]
            .filter(Boolean)
            .join("\n\n"),
          kind: TaskKind.TASK,
          line: LineKind.MAINTENANCE,
          localOnly: false,
          memberId: null,
          modulePaths: [],
          priority: TaskPriority.HIGH,
          projectId: merge.projectId,
          state: TaskState.IDEA,
          title: i18next.t("autonomy:card.title", { project: run.projectName })
        });
        if (error) throw error;
      });
      log.warn("Automatic merging taken away", { projectId: merge.projectId, reason, runId });
    },

    /** Merged on what was written down before. Found out later when the server stopped in between. */
    merged(runId: string, commit: string): boolean {
      const merge = orm.select().from(automaticMerges).where(eq(automaticMerges.runId, runId)).get();
      if (!merge || merge.mergedAt || merge.facts.commit !== commit) return false;
      orm.update(automaticMerges).set({ mergedAt: now() }).where(eq(automaticMerges.runId, runId)).run();
      return true;
    },

    state,

    switchTo(allowed: boolean): Result<{ isAllowed: boolean }> {
      try {
        settings.write(SWITCH_KEY, { isAllowed: allowed });
        log.info("Automatic merging switched", { allowed });
        return [null, { isAllowed: allowed }];
      } catch (error) {
        return [categorizeServiceError(error, "Switch automatic merging"), null];
      }
    },

    wasApprovedByServer: (runId: string): boolean =>
      orm
        .select({ id: runDecisions.id })
        .from(runDecisions)
        .where(
          and(
            eq(runDecisions.runId, runId),
            eq(runDecisions.kind, DecisionKind.APPROVE),
            eq(runDecisions.isAutomatic, true)
          )
        )
        .get() !== undefined
  };
}
