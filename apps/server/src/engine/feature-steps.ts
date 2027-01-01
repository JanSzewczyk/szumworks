import { randomUUID } from "node:crypto";
import type { Project } from "@szumworks/shared/schemas/project";
import { type AgentResult, AgentResultSchema, type Finding } from "@szumworks/shared/schemas/run";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { AgentStatus, DecisionKind, FindingSeverity, RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";
import { flowStep } from "@szumworks/shared/utils/flow";
import i18next from "i18next";
import { z } from "zod";
import type { SliceInput, TaskRepository } from "#board/repository";
import {
  type FeatureContext,
  type Objection,
  planPrompt,
  planReviewPrompt,
  researchPrompt,
  specificationPrompt
} from "#engine/feature-prompts";
import type { Staff, Worker } from "#engine/members";
import type { RunRepository, StepRow } from "#engine/repository";
import type { StepContext, StepEnd } from "#engine/steps";
import type { Worktree } from "#engine/worktree";
import {
  briefOf,
  criteriaOf,
  DocumentName,
  openQuestionsOf,
  parseTasks,
  renderPlan,
  renderResearch,
  renderSpec,
  renderTasks,
  SPECS_FOLDER,
  slugOf,
  withDecisions,
  withHeader
} from "#specs/documents";
import { inOrder, planProblems, specProblems } from "#specs/plan-check";
import type { SpecRepository } from "#specs/repository";

/** More would be an interrogation; the rest becomes a decision of the plan. */
const MAX_QUESTIONS = 10;

const MAX_HISTORY = 12_000;

const lines = z.array(z.string());

const SpecificationSchema = AgentResultSchema.extend({
  spec: z
    .object({
      criteria: z.array(z.object({ id: z.string().regex(/^AC\d+$/), text: z.string(), verifiedBy: z.string() })),
      decisions: lines,
      dependencies: lines,
      edgeCases: lines,
      nonGoals: lines,
      openQuestions: lines,
      requirements: lines,
      stories: lines,
      summary: z.string()
    })
    .nullable()
    .describe("The whole specification, or null while you ask.")
});

const ResearchSchema = AgentResultSchema.extend({
  facts: lines,
  files: lines,
  openQuestions: lines,
  patterns: lines,
  risks: lines
});

const PlanSchema = AgentResultSchema.extend({
  plan: z
    .object({
      approach: z.string(),
      changes: z.array(z.object({ isNew: z.boolean(), modulePath: z.string(), path: z.string(), why: z.string() })),
      contracts: z.string(),
      risks: lines
    })
    .nullable()
    .describe("The whole plan, or null while you ask."),
  slices: z.array(
    z.object({
      dependsOn: z.array(z.number().int()),
      goal: z.string(),
      tasks: z.array(
        z.object({
          acceptance: lines,
          files: lines,
          module: z.string(),
          provides: lines,
          scope: lines,
          title: z.string(),
          uses: lines
        })
      ),
      title: z.string()
    })
  )
});

/** Names the `sdd` plugin gives to what its agents find. */
const RESEARCH_FILES: Record<string, string> = {
  "codebase-surveyor": "codebase",
  "docs-researcher": "docs",
  "history-analyst": "history",
  "risk-analyst": "risks"
};

const RESEARCH_FOLDER = "research/";

type Session<T extends AgentResult> = { result: T } | { end: StepEnd };

export type FeatureTools = {
  runs: RunRepository;
  specs: SpecRepository;
  tasks: TaskRepository;
  now(): Date;
  /** Runs the worker's session and takes the secrets out of its result. */
  converse<T extends AgentResult>(
    context: StepContext,
    options: {
      first(): string | Promise<string>;
      /** The feature goes on also when this worker says it cannot do its part. */
      isOptional?: boolean;
      schema: z.ZodType<T>;
      worker: Worker;
    }
  ): Promise<Session<T>>;
};

/** The problems the server found, where the next version and the user look for them. */
function refused(result: AgentResult, problems: ReadonlyArray<string>): AgentResult {
  const findings = problems.map(
    (text): Finding => ({ file: null, line: null, severity: FindingSeverity.BLOCKING, text })
  );
  return { ...result, findings: [...result.findings, ...findings] };
}

/** Only what every member returns is saved with the step; the rest is in the documents. */
function common(result: AgentResult): AgentResult {
  return AgentResultSchema.parse(result);
}

/** The steps that turn an idea into slices. They read the project and write documents, never a file of it. */
export function createFeatureSteps({ converse, now, runs, specs, tasks }: FeatureTools) {
  function contextOf({ run }: StepContext, project: Project): FeatureContext {
    return {
      description: run.task.description,
      modules: project.modules,
      questions: runs.questions(run.id),
      spec: specs.read(run.taskId, DocumentName.SPEC),
      title: run.task.title
    };
  }

  /** Why the step is done once more: what was sent back to it, and by whom. */
  function objectionTo({ history, run, step }: StepContext): Objection {
    const cause = history.findLast((item) => item.status === RunStepStatus.FAILED && !item.failure);
    const isMine = cause && flowStep(run, cause.kind)?.returnsTo === step.kind;
    if (!isMine) return { findings: [], note: null, problems: null };
    const isUsers = cause.kind === RunStepKind.SPEC_APPROVAL || cause.kind === RunStepKind.PLAN_APPROVAL;
    const note = runs.decisions(run.id).findLast((item) => item.kind === DecisionKind.SEND_BACK)?.reason ?? null;
    /** The user saw what was wrong with the version they sent back, and the author should too. */
    const judged = isUsers
      ? history.findLast((item) => item.position < cause.position && item.round === cause.round && item.result)
      : cause;
    const findings = judged?.result?.findings ?? [];
    const isServers = judged?.kind !== RunStepKind.PLAN_REVIEW;
    return {
      findings: isServers ? [] : findings,
      note: isUsers ? note : null,
      problems: isServers ? findings.map((item) => `- ${item.text}`).join("\n") : null
    };
  }

  /** A folder of its own for the documents, which no other feature and nothing in the repository has. */
  async function folderOf({ run }: StepContext, tree: Worktree): Promise<string> {
    const known = specs.find(run.taskId);
    if (known) return known.slug;
    const base = slugOf(run.task.title);
    for (let number = 1; ; number += 1) {
      const slug = number === 1 ? base : `${base}-${number}`;
      const [error] = await tree.git(["cat-file", "-e", `${run.headCommit}:${SPECS_FOLDER}/${slug}`]);
      if (error && !specs.isTaken(run.projectId, slug)) return specs.create(run.taskId, slug).slug;
    }
  }

  function save({ run, step }: StepContext, name: string, content: string): void {
    specs.save(run.taskId, { content, name, runId: run.id, stepId: step.id });
  }

  function ended(step: StepRow, commit: string, result: AgentResult, problems: ReadonlyArray<string>): StepEnd {
    const saved = refused(common(result), problems);
    runs.addFindings(step, saved.findings);
    return { kind: problems.length > 0 ? "failed" : "passed", values: { endCommit: commit, result: saved } };
  }

  async function specification(
    context: StepContext,
    project: Project,
    tree: Worktree,
    worker: Worker
  ): Promise<StepEnd> {
    const { run, step } = context;
    await folderOf(context, tree);
    const session = await converse(context, {
      first: () => specificationPrompt(contextOf(context, project), objectionTo(context)),
      schema: SpecificationSchema,
      worker
    });
    if ("end" in session) return session.end;
    const { result } = session;
    if (!result.spec) return ended(step, run.headCommit, result, [i18next.t("specs:noDocument")]);
    const created = now().toISOString().slice(0, 10);
    const content = renderSpec(result.spec, { branch: run.branch, created, title: run.task.title });
    save(context, DocumentName.SPEC, content);
    return ended(step, run.headCommit, result, specProblems(criteriaOf(content)));
  }

  async function historyOf(tree: Worktree, commit: string, worker: Worker): Promise<string> {
    const isAnalyst = worker.agent === "history-analyst";
    const range = isAnalyst
      ? ["--max-count=60", "--stat=100", "--format=%n%h %ad %s%n%b"]
      : ["--max-count=20", "--format=%h %ad %s"];
    const [, log] = await tree.git(["log", "--no-merges", "--date=short", ...range, commit]);
    return (log ?? "").slice(0, MAX_HISTORY);
  }

  async function research(context: StepContext, project: Project, tree: Worktree, worker: Worker): Promise<StepEnd> {
    const { run, step } = context;
    const session = await converse(context, {
      first: async () =>
        researchPrompt(contextOf(context, project), { history: await historyOf(tree, run.headCommit, worker) }),
      isOptional: true,
      schema: ResearchSchema,
      worker
    });
    if ("end" in session) return session.end;
    const { result } = session;
    /** The plan and the user have to know what nobody looked at. */
    const isMissing = result.status === AgentStatus.BLOCKED;
    const gaps = isMissing ? [i18next.t("specs:notResearched", { notes: result.notes })] : [];
    const name = (worker.agent && RESEARCH_FILES[worker.agent]) ?? slugOf(worker.name);
    save(
      context,
      `${RESEARCH_FOLDER}${name}.md`,
      renderResearch(
        { ...result, risks: [...gaps, ...result.risks] },
        {
          agent: worker.agent ?? worker.name,
          brief: run.task.title,
          commit: run.headCommit,
          date: now().toISOString().slice(0, 10)
        }
      )
    );
    return ended(step, run.headCommit, result, []);
  }

  function researchOf(taskId: string): Array<{ name: string; content: string }> {
    return specs.latest(taskId).filter((document) => document.name.startsWith(RESEARCH_FOLDER));
  }

  /** Asks everything the research left open at once, and writes the answers into the specification. */
  function questions(context: StepContext): StepEnd {
    const { run, step } = context;
    const spec = specs.read(run.taskId, DocumentName.SPEC) ?? "";
    const found = [spec, ...researchOf(run.taskId).map((document) => document.content)].flatMap(openQuestionsOf);
    const wanted = [...new Set(found)].slice(0, MAX_QUESTIONS);
    const asked = runs.questions(run.id);
    /** Asked by this step, or by an attempt of it that was stopped. */
    const open = wanted.filter((text) => !asked.some((item) => item.question === text && item.answer !== null));
    for (const text of open) {
      if (!asked.some((item) => item.question === text && item.stepId === step.id)) runs.addQuestion(step, text);
    }
    if (open.length > 0) return { kind: "waiting", status: RunStatus.WAITING_ANSWER };
    const decisions = asked
      .filter((item) => wanted.includes(item.question) && item.answer !== null)
      .map(({ answer, question }) => ({ answer: answer ?? "", question }));
    if (decisions.length > 0) save(context, DocumentName.SPEC, withDecisions(spec, decisions));
    return { kind: "passed", values: { endCommit: run.headCommit } };
  }

  function problemsOf(taskId: string, project: Project): Array<string> {
    const slices = parseTasks(specs.read(taskId, DocumentName.TASKS) ?? "", project.modules);
    const criteria = criteriaOf(specs.read(taskId, DocumentName.SPEC) ?? "");
    return planProblems(slices, { criteria, modules: project.modules });
  }

  async function plan(context: StepContext, project: Project, tree: Worktree, worker: Worker): Promise<StepEnd> {
    const { run, step } = context;
    const session = await converse(context, {
      first: () =>
        planPrompt(contextOf(context, project), {
          objection: objectionTo(context),
          plan: specs.read(run.taskId, DocumentName.PLAN),
          research: researchOf(run.taskId),
          tasks: specs.read(run.taskId, DocumentName.TASKS)
        }),
      schema: PlanSchema,
      worker
    });
    if ("end" in session) return session.end;
    const { result } = session;
    if (!result.plan) return ended(step, run.headCommit, result, [i18next.t("specs:noDocument")]);
    const about = { modules: project.modules, slug: await folderOf(context, tree), title: run.task.title };
    save(context, DocumentName.PLAN, renderPlan(result.plan, about));
    save(context, DocumentName.TASKS, renderTasks(result.slices, about));
    return ended(step, run.headCommit, result, problemsOf(run.taskId, project));
  }

  async function planReview(context: StepContext, project: Project, worker: Worker): Promise<StepEnd> {
    const { run, step } = context;
    const session = await converse(context, {
      first: () =>
        planReviewPrompt(contextOf(context, project), {
          plan: specs.read(run.taskId, DocumentName.PLAN),
          tasks: specs.read(run.taskId, DocumentName.TASKS)
        }),
      schema: AgentResultSchema,
      worker
    });
    if ("end" in session) return session.end;
    const end = ended(step, run.headCommit, session.result, []);
    const isRefused = session.result.findings.some((item) => item.severity === FindingSeverity.BLOCKING);
    return isRefused && end.kind === "passed" ? { ...end, kind: "failed" } : end;
  }

  /**
   * Makes the tasks of the plan the user approved. The plan is checked again, because the modules of the project may
   * have changed since, and everything is saved at once, so a restart finds either all slices or none.
   */
  function split({ run, step }: StepContext, project: Project): StepEnd {
    const feature = tasks.find(run.taskId);
    if (tasks.slices(run.taskId).length > 0) return { kind: "passed", values: { endCommit: run.headCommit } };
    const empty = { changedFiles: [], criteria: [], findings: [], notes: "", question: null, status: "done" as const };
    if (!(feature && specs.find(run.taskId)?.planApprovedAt)) {
      return ended(step, run.headCommit, empty, [i18next.t("errors:planNotApproved")]);
    }
    const problems = problemsOf(run.taskId, project);
    if (problems.length > 0) return ended(step, run.headCommit, empty, problems);

    const criteria = criteriaOf(specs.read(run.taskId, DocumentName.SPEC) ?? "");
    const slices = parseTasks(specs.read(run.taskId, DocumentName.TASKS) ?? "", project.modules);
    const ids = new Map(slices.map((slice) => [slice.number, randomUUID() as string]));
    const inputs = slices.map((slice): SliceInput => {
      const modulePaths = inOrder([...new Set(slice.tasks.map((task) => task.module))], project.modules);
      const served = new Set(slice.tasks.flatMap((task) => task.acceptance));
      return {
        dependsOn: slice.dependsOn.flatMap((number) => ids.get(number) ?? []),
        id: ids.get(slice.number) ?? randomUUID(),
        input: {
          criteria: criteria.filter((item) => served.has(item.id)).map((item) => `${item.id}: ${item.text}`),
          description: slice.goal,
          kind: TaskKind.SLICE,
          line: feature.line,
          localOnly: feature.localOnly,
          memberId: null,
          modulePaths,
          priority: feature.priority,
          projectId: feature.projectId,
          state: TaskState.READY,
          title: slice.title
        },
        parts: modulePaths.map((modulePath) => {
          const own = slice.tasks.filter((task) => task.module === modulePath);
          return { brief: briefOf(own), modulePath, taskIds: own.map((task) => task.id) };
        }),
        position: slice.number
      };
    });
    runs.transaction(() => {
      tasks.createSlices(run.taskId, inputs);
      for (const name of [DocumentName.SPEC, DocumentName.PLAN]) {
        const status = name === DocumentName.SPEC ? "planned" : "tasks-ready";
        const content = withHeader(specs.read(run.taskId, name) ?? "", "Status", status);
        specs.save(run.taskId, { content, name, runId: run.id, stepId: step.id });
      }
    });
    return { kind: "passed", values: { endCommit: run.headCommit } };
  }

  return {
    async perform(context: StepContext, project: Project, tree: Worktree, staff: Staff): Promise<StepEnd> {
      const { kind } = context.step;
      if (kind === RunStepKind.QUESTIONS) return questions(context);
      if (kind === RunStepKind.SPLIT) return split(context, project);
      const worker = staff.workerFor(context.step);
      if (!worker) return { kind: "skipped", values: { endCommit: context.run.headCommit } };
      switch (kind) {
        case RunStepKind.SPECIFICATION:
          return specification(context, project, tree, worker);
        case RunStepKind.RESEARCH:
          return research(context, project, tree, worker);
        case RunStepKind.PLAN:
          return plan(context, project, tree, worker);
        case RunStepKind.PLAN_REVIEW:
          return planReview(context, project, worker);
        default:
          throw new Error(`${RunFlow.FEATURE} has no step ${kind}`);
      }
    }
  };
}
