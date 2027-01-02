import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { DISCOVERY_SKILLS } from "@szumworks/shared/constants/routine";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type { Project } from "@szumworks/shared/schemas/project";
import { type AgentResult, AgentResultSchema } from "@szumworks/shared/schemas/run";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import { CheckKind } from "@szumworks/shared/types/check";
import { EvidenceSource, ImprovementSize } from "@szumworks/shared/types/improvement";
import { LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { inputOf } from "@szumworks/shared/utils/task";
import i18next from "i18next";
import { z } from "zod";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import { brokenPlaces, type Material, readNotes } from "#discovery/evidence";
import type { DiscoveryRepository, Proposal } from "#discovery/repository";
import { type CheckProblem, createCheckProblems } from "#engine/check-problems";
import type { Worker } from "#engine/members";
import {
  coveragePrompt,
  deadCodePrompt,
  discoveryPrompt,
  type TriageSource,
  triagePrompt
} from "#engine/routine-prompts";
import type { Worktree } from "#engine/worktree";
import { type KeyedCard, Repeat, type RoutineRepository } from "#foreman/repository";
import { type Gh, repositorySlug } from "#scheduler/github";

/** Cards one run may make, whatever it was told. */
const MAX_CARDS: Partial<Record<RoutineKind, number>> = {
  [RoutineKind.COVERAGE]: 5,
  [RoutineKind.DEAD_CODE]: 1,
  [RoutineKind.TRIAGE]: 20
};

/** Reports read at a time; the rest waits for the next one. */
const MAX_SOURCES = 20;
const MAX_SOURCE_TEXT = 4000;

/** Of the issues a search for improvements reads, more but shorter: it looks for what comes back. */
const MAX_ISSUES = 40;
const MAX_ISSUE_TEXT = 800;

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 6000;
const MAX_CRITERIA = 10;
const MAX_CRITERION = 500;

const DraftSchema = z.object({
  criteria: z.array(z.string()).describe("Checks that say when the work is done, each answerable with yes or no."),
  description: z.string().describe("The problem and where it is, in Markdown."),
  line: z.enum([LineKind.MAINTENANCE, LineKind.FEATURES]).describe("`maintenance` for a repair, `features` for new."),
  module: z.string().nullable().describe("Path of the module it concerns, or null."),
  priority: z.enum(TaskPriority),
  source: z.string().describe("What the card is about, exactly as the instructions say."),
  title: z.string()
});

type Draft = z.infer<typeof DraftSchema>;

const ProposalSchema = z.object({
  criteria: z.array(z.string()).describe("Checks that say when the work is done, each answerable with yes or no."),
  evidence: z.array(z.string()).describe("Names of the evidence, copied exactly."),
  line: z.enum([LineKind.MAINTENANCE, LineKind.FEATURES]).describe("`maintenance` for a repair, `features` for new."),
  module: z.string().nullable().describe("Path of the module it concerns, or null."),
  priority: z.enum(TaskPriority),
  problem: z.string().describe("What is wrong now, whom it hurts and where it is, in Markdown."),
  size: z.enum(ImprovementSize),
  title: z.string()
});

/** What a member who reports hands in. The server makes the cards, so `cards` is only a proposal. */
function reportOf<T extends z.ZodType>(draft: T) {
  return AgentResultSchema.extend({
    cards: z.array(draft).describe("Proposed tasks. Empty when nothing is worth doing.")
  });
}

const IssuesSchema = z.array(
  z.object({
    body: z.string().nullable(),
    created_at: z.iso.datetime().optional(),
    html_url: z.string(),
    labels: z.array(z.object({ name: z.string() })),
    number: z.number().int(),
    pull_request: z.unknown().optional(),
    title: z.string(),
    updated_at: z.string()
  })
);

type Source = TriageSource & {
  createdAt: string | null;
  /** Nothing about the same key is ever proposed again. */
  key: string;
  /** Marks a report that was read and led to nothing, until someone adds to it. */
  seen: string;
  url: string | null;
  localOnly: boolean;
};

/** The user approves what they see, so nothing may hide in a card: no comments, no invisible characters. */
function visibleText(text: string, limit: number): string {
  return text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/[\p{Cf}\p{Co}\p{Cn}]/gu, "")
    .replace(/[^\P{Cc}\n\t]/gu, "")
    .trim()
    .slice(0, limit);
}

/** The module a file belongs to: the deepest one that holds it. */
function moduleOf(project: Project, file: string): string | null {
  const holders = project.modules
    .map((module) => module.path)
    .filter((folder) => folder === "." || file.startsWith(`${folder}/`))
    .sort((a, b) => b.length - a.length);
  return holders[0] ?? null;
}

type RunOf = { id: string; projectId: string };

export type ReportWork = {
  prompt: string;
  schema: z.ZodType<AgentResult & { cards: Array<unknown> }>;
  /** Turns the proposals into cards under keys of the server, and says what it left out. */
  save(run: RunOf, cards: ReadonlyArray<unknown>, folder: string): ReadonlyArray<string>;
};

function workOf<T extends z.ZodType>(
  draft: T,
  prompt: string,
  save: (run: RunOf, drafts: Array<z.infer<T>>, folder: string) => ReadonlyArray<string> | undefined
): ReportWork {
  return {
    prompt,
    save: (run, cards, folder) => save(run, z.array(draft).parse(cards), folder) ?? [],
    schema: reportOf(draft)
  };
}

/** What a report is about, and what it may use. */
export type ReportScope = {
  project: Project;
  run: { id: string; projectId: string; baseCommit: string };
  tree: Worktree;
  worker: Worker;
  /** Why the app is not running, or `null` when it is. Only the search for improvements asks. */
  appReason: string | null;
};

/** What each routine that reports looks at, and what becomes of its proposals. */
export function createReports({
  discovery,
  gh,
  projects,
  routines,
  tasks
}: {
  discovery: DiscoveryRepository;
  gh: Gh;
  projects: CatalogRepository;
  routines: RoutineRepository;
  tasks: TaskRepository;
}) {
  const checkProblems = createCheckProblems({ gh, projects, routines, tasks });

  function openTasks(projectId: string): Array<Task> {
    const [error, all] = tasks.list();
    if (error) throw error;
    return all.filter((task) => task.projectId === projectId && task.state !== TaskState.DONE);
  }

  /** Always an idea: only the user makes a task ready. */
  function toInput(
    project: Project,
    draft: Pick<Draft, "criteria" | "description" | "priority" | "title">,
    values: Partial<TaskInput>
  ): TaskInput | null {
    const title = visibleText(draft.title, MAX_TITLE).replace(/\s+/g, " ");
    if (!title) return null;
    return {
      criteria: draft.criteria
        .map((criterion) => visibleText(criterion, MAX_CRITERION).replace(/\s+/g, " "))
        .filter(Boolean)
        .slice(0, MAX_CRITERIA),
      description: visibleText(draft.description, MAX_DESCRIPTION),
      kind: TaskKind.TASK,
      line: LineKind.MAINTENANCE,
      localOnly: false,
      memberId: null,
      modulePaths: [],
      priority: draft.priority,
      ...values,
      projectId: project.id,
      state: TaskState.IDEA,
      title
    };
  }

  function coverage(project: Project): ReportWork {
    const limit = MAX_CARDS[RoutineKind.COVERAGE] ?? 1;
    return workOf(
      DraftSchema,
      coveragePrompt({ existing: openTasks(project.id).map((task) => task.title), limit }),
      (run, drafts, folder) => {
        const cards = drafts.flatMap((draft): Array<KeyedCard> => {
          const file = path.posix.normalize(draft.source.trim());
          if (file.startsWith("..") || path.posix.isAbsolute(file) || !existsSync(path.join(folder, file))) return [];
          const modulePath = moduleOf(project, file);
          const input = toInput(project, draft, { modulePaths: modulePath === null ? [] : [modulePath] });
          return input ? [{ input, key: file }] : [];
        });
        routines.addCards(run, RoutineKind.COVERAGE, { cards: cards.slice(0, limit), repeat: Repeat.AFTER_DONE });
        return undefined;
      }
    );
  }

  function deadCode(project: Project): ReportWork {
    return workOf(DraftSchema, deadCodePrompt(), (run, drafts) => {
      const input = drafts[0] ? toInput(project, drafts[0], {}) : null;
      const cards = input ? [{ input, key: "removal" }] : [];
      routines.addCards(run, RoutineKind.DEAD_CODE, { cards, repeat: Repeat.AFTER_DONE });
      return undefined;
    });
  }

  async function issues(slug: string): Promise<Result<Array<Source>>> {
    const [error, output] = await gh([
      "api",
      `repos/${slug}/issues?state=open&sort=created&direction=desc&per_page=100`
    ]);
    if (error) return [error, null];
    try {
      const found = IssuesSchema.parse(JSON.parse(output)).filter((issue) => !issue.pull_request);
      return [
        null,
        found.map((issue) => ({
          createdAt: issue.created_at ?? null,
          key: `issue:${issue.number}`,
          labels: issue.labels.map((label) => label.name),
          localOnly: false,
          seen: `seen:issue:${issue.number}:${issue.updated_at}`,
          source: `issue:${issue.number}`,
          text: (issue.body ?? "").slice(0, MAX_SOURCE_TEXT),
          title: issue.title,
          url: issue.html_url
        }))
      ];
    } catch (parseError) {
      return [categorizeServiceError(parseError, "Read issues"), null];
    }
  }

  /** The alerts the guard found and nobody has taken on yet. */
  function alerts(projectId: string): Array<Source> {
    return openTasks(projectId)
      .filter((task) => task.checkKind === CheckKind.SECURITY && task.state === TaskState.IDEA)
      .map((task) => {
        const text = `${task.title}\n${task.description}`;
        const digest = createHash("sha256").update(text).digest("hex").slice(0, 16);
        const key = `check:${task.checkKind}:${digest}`;
        return {
          createdAt: null,
          key,
          labels: [],
          /** An open security problem is not for a public page. */
          localOnly: true,
          seen: key,
          source: `check:${task.checkKind}`,
          text: task.description.slice(0, MAX_SOURCE_TEXT),
          title: task.title,
          url: null
        };
      });
  }

  /** The guard's task as its check writes it. */
  function plain({ finding, task }: CheckProblem): TaskInput {
    const { criteria, description, title } = finding;
    return { ...inputOf(task), criteria, description, modulePaths: [], title };
  }

  /** The guard's task with the cause added. Its title, links and own criterion stay as the check wrote them. */
  function explained(project: Project, problem: CheckProblem, draft: Draft | undefined): TaskInput | null {
    const { finding } = problem;
    const input = draft ? toInput(project, { ...draft, title: finding.title }, {}) : null;
    if (!(draft && input?.description)) return null;
    const { module } = draft;
    return {
      ...plain(problem),
      criteria: [...new Set([...finding.criteria, ...input.criteria])],
      description: [input.description, i18next.t("routine:checkResult"), finding.description].join("\n\n"),
      modulePaths: project.modules.some(({ path: known }) => known === module) && module !== null ? [module] : []
    };
  }

  /** `null` when nothing new has come in, and then no model is asked. */
  async function triage(scope: ReportScope): Promise<Result<ReportWork | null> | [Error, null]> {
    const { project, worker } = scope;
    const slug = repositorySlug(project.remoteUrl);
    const [error, reported] = slug ? await issues(slug) : [null, []];
    if (error) return [error, null];
    const notices: Array<string> = [];
    const [checksError, problems] = await checkProblems(scope, (text) => notices.push(text));
    if (checksError) return [checksError, null];
    const fresh = [...alerts(project.id), ...reported]
      .filter(
        ({ key, seen, url }) =>
          !(
            routines.hasCard(project.id, RoutineKind.TRIAGE, key) ||
            routines.hasCard(project.id, RoutineKind.TRIAGE, seen) ||
            (url !== null && routines.isOnBoard(url))
          )
      )
      .slice(0, MAX_SOURCES);
    if (fresh.length === 0 && problems.length === 0) return [null, null];
    const modulePaths = project.modules.map((module) => module.path);
    /** Otherwise the tasks to explain would look like work that is already proposed. */
    const isExplained = new Set(problems.map(({ task }) => task.id));
    return [
      null,
      workOf(
        DraftSchema,
        triagePrompt({
          existing: openTasks(project.id).flatMap((task) => (isExplained.has(task.id) ? [] : [task.title])),
          modules: modulePaths,
          problems: problems.map(({ finding, logs, source }) => ({
            criteria: finding.criteria,
            logs,
            source,
            text: finding.description,
            title: finding.title
          })),
          sources: fresh.map(({ labels, source, text, title }) => ({ labels, source, text, title }))
        }),
        (run, drafts) => {
          const mayAdd = worker.permissions.includes("add-cards");
          const allowed = mayAdd ? drafts : [];
          const cards = allowed.flatMap((draft): Array<KeyedCard> => {
            const source = fresh.find((item) => item.source === draft.source.trim());
            if (!source) return [];
            const from = source.url
              ? i18next.t("routine:fromIssue", { url: source.url })
              : i18next.t("routine:fromCheck", { title: source.title });
            const input = toInput(project, draft, {
              line: draft.line,
              localOnly: source.localOnly,
              modulePaths: draft.module !== null && modulePaths.includes(draft.module) ? [draft.module] : []
            });
            if (!input) return [];
            return [{ input: { ...input, description: `${input.description}\n\n${from}`.trim() }, key: source.key }];
          });
          routines.addCards(run, RoutineKind.TRIAGE, {
            cards: cards.slice(0, MAX_CARDS[RoutineKind.TRIAGE]),
            repeat: Repeat.NEVER,
            seen: fresh.map((source) => source.seen)
          });
          const changed = problems.filter((problem) => {
            const draft = allowed.find((item) => item.source.trim() === problem.source);
            return !routines.enrich(run, {
              ...problem,
              input: explained(project, problem, draft),
              plain: plain(problem)
            });
          });
          return [
            ...notices,
            ...changed.map(({ finding }) => i18next.t("routine:checkTaskChanged", { title: finding.title }))
          ];
        }
      )
    ];
  }

  /** Everything the server can read by itself. A source that does not answer is left out, and the run says so. */
  async function gather({ project, run, tree }: ReportScope, say: (text: string) => void): Promise<Array<Material>> {
    const slug = repositorySlug(project.remoteUrl);
    const [error, reported] = slug ? await issues(slug) : [null, []];
    if (error) say(i18next.t("routine:issuesGone", { reason: error.message }));
    const notes = discovery.notesOf(project.id);
    if (notes.isSet && notes.folder === null) say(i18next.t("routine:notesGone"));
    const asked = (reported ?? []).slice(0, MAX_ISSUES).map(
      (issue): Material => ({
        evidence: {
          id: issue.key,
          level: 1,
          since: issue.createdAt,
          source: EvidenceSource.ISSUE,
          text: visibleText(issue.title, MAX_TITLE).replace(/\s+/g, " "),
          url: issue.url
        },
        text: issue.text.slice(0, MAX_ISSUE_TEXT)
      })
    );
    return [
      ...(await brokenPlaces(tree, run.baseCommit)),
      ...asked,
      ...(notes.folder === null ? [] : readNotes(notes.folder))
    ];
  }

  async function discover(
    scope: ReportScope & { missingSkills: ReadonlyArray<string> },
    say: (text: string) => void
  ): Promise<ReportWork> {
    const { appReason, missingSkills, project, run, worker } = scope;
    const materials = await gather(scope, say);
    discovery.see(
      run,
      materials.map(({ evidence }) => evidence)
    );
    /** What the user wrote for themselves stays on this computer, and so does what was made of it. */
    const localOnly = materials.some(({ evidence }) => evidence.source === EvidenceSource.NOTE);
    const modulePaths = project.modules.map((module) => module.path);
    const prompt = discoveryPrompt({
      appReason,
      existing: openTasks(project.id).map((task) => task.title),
      limit: discovery.room(project.id),
      materials: materials.map(({ evidence, text }) => ({ about: evidence.text, evidence: evidence.id, text })),
      modules: modulePaths,
      rejected: discovery.rejected(project.id),
      skills: DISCOVERY_SKILLS.filter((skill) => !missingSkills.includes(skill))
    });
    return workOf(ProposalSchema, prompt, (of, drafts) => {
      const proposals = (worker.permissions.includes("add-cards") ? drafts : []).flatMap((draft): Array<Proposal> => {
        const { evidence, line, module, problem, size } = draft;
        const input = toInput(
          project,
          { ...draft, description: problem },
          { line, localOnly, modulePaths: module !== null && modulePaths.includes(module) ? [module] : [] }
        );
        return input?.description && input.criteria.length > 0 ? [{ evidence, input, size }] : [];
      });
      return discovery
        .add(of, proposals)
        .map(({ reason, title }) => i18next.t("routine:proposalLeft", { context: reason, title }));
    });
  }

  return {
    discover,

    /** Whether the search has anything to do: with every place taken a model would be asked in vain. */
    hasRoom: (projectId: string): boolean => discovery.room(projectId) > 0,

    async work(kind: RoutineKind, scope: ReportScope): Promise<Result<ReportWork | null> | [Error, null]> {
      if (kind === RoutineKind.COVERAGE) return [null, coverage(scope.project)];
      if (kind === RoutineKind.DEAD_CODE) return [null, deadCode(scope.project)];
      return triage(scope);
    }
  };
}
