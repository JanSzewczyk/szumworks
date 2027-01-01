import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import { EVALUATED_FLOWS } from "@szumworks/shared/constants/evaluation";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { CaseDraft, CaseInput, EvalCase } from "@szumworks/shared/schemas/evaluation";
import type { GateStep, Project } from "@szumworks/shared/schemas/project";
import type { RunDetails } from "@szumworks/shared/schemas/run";
import { type CaseSet, CaseState, EvaluationStatus } from "@szumworks/shared/types/evaluation";
import type { RunFlow } from "@szumworks/shared/types/flow";
import { StepStatus } from "@szumworks/shared/types/project";
import { EvidenceKind, RunStatus } from "@szumworks/shared/types/run";
import { and, desc, eq, ne } from "drizzle-orm";
import i18next from "i18next";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { evalCases, evalTrials, evaluations } from "#db/schema";
import type { Engine } from "#engine/engine";
import { answersText } from "#engine/prompts";
import type { RunRepository } from "#engine/repository";
import type { Worktree } from "#engine/worktree";
import { type Bench, isGreen } from "#evals/bench";
import type { CaseRow } from "#evals/lab";
import type { CaseFeature } from "#evals/records";
import { type CaseStore, testFilesOf } from "#evals/store";
import type { SpecRepository } from "#specs/repository";

const log = getLogger(["app", "evals", "cases"]);

const MAX_DETAIL = 2000;

const ENDED = new Set<RunStatus>([
  RunStatus.BLOCKED,
  RunStatus.CLOSED,
  RunStatus.DISCARDED,
  RunStatus.MERGED,
  RunStatus.STOPPED
]);

const FLOWS = new Set<RunFlow>(EVALUATED_FLOWS);

type Verdict = Pick<CaseRow, "state" | "stateDetail">;

function refusal(message: string, code: ServiceErrorCode = ServiceErrorCode.VALIDATION): [ServiceError, null] {
  return [new ServiceError(code, message), null];
}

function toCase({ project, ...row }: CaseRow): EvalCase {
  const { feature, modulePaths, solutionCommit, ...rest } = row;
  return { ...rest, createdAt: row.createdAt.toISOString(), projectName: project.name };
}

function broken(steps: ReadonlyArray<GateStep>): Verdict {
  const failed = steps.find((step) => step.status === StepStatus.FAILED);
  const stateDetail = failed ? `$ ${failed.command}\n${failed.output}`.slice(-MAX_DETAIL) : "";
  return { state: CaseState.BROKEN, stateDetail };
}

/** Criteria a hidden test was shown to prove, by the same rules as in the run itself. */
function coveredBy({ evidence }: RunDetails, tests: ReadonlyArray<string>): Array<number> {
  const proven = evidence.filter(
    (item) => item.isValid && item.kind === EvidenceKind.TEST && tests.includes(path.posix.normalize(item.ref))
  );
  return [...new Set(proven.map((item) => item.criterion))].sort((a, b) => a - b);
}

/**
 * Runs kept as tasks to try variants on. Before a case may be used, the project's own commands say whether it can
 * tell a good answer from a bad one; that asks no model and costs nothing.
 */
export function createCases({
  bench,
  database: { orm },
  engine,
  now = () => new Date(),
  projects,
  runs,
  specs,
  store,
  tasks,
  transcriptsDir
}: {
  bench: Bench;
  database: AppDatabase;
  engine: Pick<Engine, "details" | "diff">;
  now?: (() => Date) | undefined;
  projects: CatalogRepository;
  runs: RunRepository;
  specs: SpecRepository;
  store: CaseStore;
  tasks: TaskRepository;
  transcriptsDir: string;
}) {
  const controller = new AbortController();
  /** One check at a time: they use the same processor as everything else. */
  let queue: Promise<void> = Promise.resolve();

  function find(id: string): CaseRow | null {
    return orm.select().from(evalCases).where(eq(evalCases.id, id)).get() ?? null;
  }

  function caseOf(runId: string): string | null {
    return orm.select({ id: evalCases.id }).from(evalCases).where(eq(evalCases.runId, runId)).get()?.id ?? null;
  }

  /** As the project is now in what belongs to this computer, and as it was in what belongs to the commit. */
  function projectFor(row: CaseRow): Result<Project> {
    const [error, live] = projects.find(row.projectId);
    return error ? [error, null] : [null, { ...row.project, env: live.env, name: live.name, path: live.path }];
  }

  async function examine(row: CaseRow, project: Project): Promise<Result<Verdict>> {
    const { signal } = controller;
    const name = `case-${row.id}`;
    const [repoError, repo] = await store.repositoryFor(row.id, name, project.mainBranch);
    if (repoError) return [repoError, null];

    async function onBase(tree: Worktree): Promise<Result<Verdict>> {
      const plain = await bench.check(tree, row.baseCommit, project, signal);
      if (!isGreen(plain)) return [null, broken(plain)];
      if (row.tests.length === 0) return [null, { state: CaseState.READY, stateDetail: "" }];
      const [resetError] = await bench.reset(tree, row.baseCommit);
      if (resetError) return [resetError, null];
      const [testsError] = await store.placeTests(row.id, tree.folder, row.tests);
      if (testsError) return [testsError, null];
      const isBlind = isGreen(await bench.check(tree, row.baseCommit, project, signal));
      return [null, { state: isBlind ? CaseState.BLIND : CaseState.READY, stateDetail: "" }];
    }
    async function onSolution(tree: Worktree, commit: string): Promise<Result<Verdict>> {
      const steps = await bench.check(tree, commit, project, signal);
      return [null, isGreen(steps) ? { state: CaseState.READY, stateDetail: "" } : broken(steps)];
    }

    try {
      const [baseError, base] = await bench.withCheckout({ commit: row.baseCommit, name, repo }, onBase);
      if (baseError) return [baseError, null];
      if (base.state !== CaseState.READY || !row.isSolved) return [null, base];
      const [solutionError, commit] = await store.solutionFor(row.id, repo);
      if (solutionError) return [solutionError, null];
      return await bench.withCheckout({ commit, name, repo }, (tree) => onSolution(tree, commit));
    } finally {
      rmSync(repo, { force: true, recursive: true });
    }
  }

  async function prove(id: string): Promise<void> {
    const row = find(id);
    if (!row || controller.signal.aborted) return;
    const [projectError, project] = projectFor(row);
    if (projectError) return;
    const [error, verdict] = await examine(row, project);
    /** Commands that were cut short have said nothing; the check is made again after the next start. */
    if (controller.signal.aborted) return;
    const saved = error ? { state: CaseState.BROKEN, stateDetail: error.message } : verdict;
    orm.update(evalCases).set(saved).where(eq(evalCases.id, id)).run();
    log.info("Case checked", { caseId: id, state: saved.state });
  }

  function enqueue(id: string): void {
    queue = queue
      .then(() => prove(id))
      .catch((error: unknown) => log.error("Check case failed", { caseId: id, error }));
  }

  function refusalOf({ run: { flow, status } }: RunDetails): string | null {
    if (!FLOWS.has(flow)) return i18next.t("errors:caseFlow");
    return ENDED.has(status) ? null : i18next.t("errors:caseNotFinished");
  }

  async function draft(runId: string): Promise<Result<CaseDraft>> {
    const [error, details] = engine.details(runId);
    if (error) return [error, null];
    const [diffError, files] = await engine.diff(runId);
    if (diffError) return [diffError, null];
    const { outcome, questions, run } = details;
    return [
      null,
      {
        caseId: caseOf(runId),
        description: [run.task.description, ...answersText(questions)].filter(Boolean).join("\n\n"),
        isSolved: run.status === RunStatus.MERGED && !outcome?.revertedAt,
        refusal: refusalOf(details),
        tests: testFilesOf(files.map((file) => file.path))
      }
    ];
  }

  function featureOf(parentId: string | null | undefined): CaseFeature | null {
    const feature = parentId ? specs.find(parentId) : null;
    if (!(feature && parentId)) return null;
    const documents = specs.latest(parentId).map(({ content, name }) => ({ content, name }));
    return { documents, slug: feature.slug, title: tasks.find(parentId)?.title ?? "" };
  }

  function patchOf(runId: string): string | null {
    const file = path.join(transcriptsDir, runId, "change.patch");
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  }

  return {
    draft,

    find,

    /** Resolves when every case has been checked. */
    idle: (): Promise<void> => queue,

    list(): Array<EvalCase> {
      return orm.select().from(evalCases).orderBy(desc(evalCases.createdAt)).all().map(toCase);
    },

    projectFor,

    /** Checks that the previous server did not finish. */
    recover(): void {
      const open = orm.select().from(evalCases).where(eq(evalCases.state, CaseState.CHECKING)).all();
      for (const { id } of open) enqueue(id);
    },

    async remove(id: string): Promise<Result<{ removed: true }>> {
      if (!find(id)) return refusal(i18next.t("errors:noCase"), ServiceErrorCode.NOT_FOUND);
      const used = orm
        .select({ id: evalTrials.id })
        .from(evalTrials)
        .innerJoin(evaluations, eq(evaluations.id, evalTrials.evaluationId))
        .where(and(eq(evalTrials.caseId, id), ne(evaluations.status, EvaluationStatus.DONE)))
        .get();
      if (used) return refusal(i18next.t("errors:caseInUse"), ServiceErrorCode.ALREADY_EXISTS);
      orm.delete(evalCases).where(eq(evalCases.id, id)).run();
      await store.remove(id);
      return [null, { removed: true }];
    },

    async save(input: CaseInput): Promise<Result<EvalCase>> {
      const [draftError, known] = await draft(input.runId);
      if (draftError) return [draftError, null];
      if (known.caseId) return refusal(i18next.t("errors:caseIsSaved"), ServiceErrorCode.ALREADY_EXISTS);
      if (known.refusal) return refusal(known.refusal);
      if (input.tests.some((file) => !known.tests.includes(file))) return refusal(i18next.t("errors:caseUnknownTests"));
      const [detailsError, details] = engine.details(input.runId);
      const run = runs.find(input.runId);
      if (detailsError || !run) return refusal(i18next.t("errors:noRun"), ServiceErrorCode.NOT_FOUND);
      if (run.task.criteria.length + input.tests.length === 0) return refusal(i18next.t("errors:caseWithoutProof"));
      const [projectError, project] = projects.find(run.projectId);
      if (projectError) return [projectError, null];

      const id = randomUUID();
      const ends = [run.headCommit, run.publishedCommit].filter((commit) => commit !== null);
      const source = { base: run.baseCommit, ends, patch: patchOf(run.id), project: project.path };
      const [storeError, solutionCommit] = await store.keep(id, source);
      if (storeError) {
        await store.remove(id);
        return [storeError, null];
      }
      const row: CaseRow = {
        baseCommit: run.baseCommit,
        covered: coveredBy(details, input.tests),
        createdAt: now(),
        feature: featureOf(run.task.parentId),
        flow: run.flow,
        id,
        isSolved: known.isSolved,
        modulePaths: run.modulePath === null ? run.modulePaths : [run.modulePath],
        /** Its variables may be secrets, and they belong to the computer rather than to the commit. */
        project: { ...project, env: {} },
        projectId: run.projectId,
        runCostUsd: details.run.costUsd,
        runId: run.id,
        set: input.set,
        solutionCommit,
        state: CaseState.CHECKING,
        stateDetail: "",
        task: { ...run.task, description: input.description },
        tests: input.tests
      };
      const { changes } = orm.insert(evalCases).values(row).onConflictDoNothing().run();
      if (changes === 0) {
        await store.remove(id);
        return refusal(i18next.t("errors:caseIsSaved"), ServiceErrorCode.ALREADY_EXISTS);
      }
      enqueue(id);
      return [null, toCase(row)];
    },

    setSet(id: string, set: CaseSet): Result<EvalCase> {
      const row = orm.update(evalCases).set({ set }).where(eq(evalCases.id, id)).returning().get();
      return row ? [null, toCase(row)] : refusal(i18next.t("errors:noCase"), ServiceErrorCode.NOT_FOUND);
    },

    async stop(): Promise<void> {
      controller.abort();
      await queue;
    }
  };
}
