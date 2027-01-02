import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { CheckKind } from "@szumworks/shared/check-kind";
import { LineKind, type Project } from "@szumworks/shared/project";
import { RoutineKind } from "@szumworks/shared/routine";
import { AgentResultSchema } from "@szumworks/shared/run";
import { categorizeServiceError, type Result } from "@szumworks/shared/service-error";
import { type Task, type TaskInput, TaskPriority, TaskState } from "@szumworks/shared/task";
import i18next from "i18next";
import { z } from "zod";
import type { TaskRepository } from "#board/repository";
import type { Worker } from "#engine/members";
import { coveragePrompt, deadCodePrompt, type TriageSource, triagePrompt } from "#engine/routine-prompts";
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

/** What a member who reports hands in. The server makes the cards, so `cards` is only a proposal. */
export const ReportResultSchema = AgentResultSchema.extend({
  cards: z.array(DraftSchema).describe("Proposed tasks. Empty when nothing is worth doing.")
});

const IssuesSchema = z.array(
  z.object({
    body: z.string().nullable(),
    html_url: z.string(),
    labels: z.array(z.object({ name: z.string() })),
    number: z.number().int(),
    pull_request: z.unknown().optional(),
    title: z.string(),
    updated_at: z.string()
  })
);

type Source = TriageSource & {
  /** Nothing about the same key is ever proposed again. */
  key: string;
  /** Marks a report that was read and led to nothing, until someone adds to it. */
  seen: string;
  url: string | null;
  localOnly: boolean;
};

/** The user approves what they see, so nothing may hide in a card: no comments, no invisible characters. */
export function visibleText(text: string, limit: number): string {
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

export type ReportWork = {
  prompt: string;
  /** Turns the proposals into cards under keys of the server, and drops what does not fit. */
  save(run: { id: string; projectId: string }, drafts: ReadonlyArray<Draft>, folder: string): number;
};

export type Reports = ReturnType<typeof createReports>;

/** What each routine that reports looks at, and what becomes of its proposals. */
export function createReports({ gh, routines, tasks }: { gh: Gh; routines: RoutineRepository; tasks: TaskRepository }) {
  function openTasks(projectId: string): Array<Task> {
    const [error, all] = tasks.list();
    if (error) throw error;
    return all.filter((task) => task.projectId === projectId && task.state !== TaskState.DONE);
  }

  /** Always an idea: only the user makes a task ready. */
  function toInput(project: Project, draft: Draft, values: Partial<TaskInput>): TaskInput | null {
    const title = visibleText(draft.title, MAX_TITLE).replace(/\s+/g, " ");
    if (!title) return null;
    return {
      criteria: draft.criteria
        .map((criterion) => visibleText(criterion, MAX_CRITERION).replace(/\s+/g, " "))
        .filter(Boolean)
        .slice(0, MAX_CRITERIA),
      description: visibleText(draft.description, MAX_DESCRIPTION),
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
    return {
      prompt: coveragePrompt({ existing: openTasks(project.id).map((task) => task.title), limit }),
      save(run, drafts, folder) {
        const cards = drafts.flatMap((draft): Array<KeyedCard> => {
          const file = path.posix.normalize(draft.source.trim());
          if (file.startsWith("..") || path.posix.isAbsolute(file) || !existsSync(path.join(folder, file))) return [];
          const modulePath = moduleOf(project, file);
          const input = toInput(project, draft, { modulePaths: modulePath === null ? [] : [modulePath] });
          return input ? [{ input, key: file }] : [];
        });
        return routines.addCards(run, RoutineKind.COVERAGE, {
          cards: cards.slice(0, limit),
          repeat: Repeat.AFTER_DONE
        });
      }
    };
  }

  function deadCode(project: Project): ReportWork {
    return {
      prompt: deadCodePrompt(),
      save(run, drafts) {
        const input = drafts[0] ? toInput(project, drafts[0], {}) : null;
        const cards = input ? [{ input, key: "removal" }] : [];
        return routines.addCards(run, RoutineKind.DEAD_CODE, { cards, repeat: Repeat.AFTER_DONE });
      }
    };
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

  /** What the guard found and nobody has taken on yet. */
  function checkResults(projectId: string): Array<Source> {
    return openTasks(projectId)
      .filter((task) => task.checkKind !== null && task.state === TaskState.IDEA)
      .map((task) => {
        const text = `${task.title}\n${task.description}`;
        const digest = createHash("sha256").update(text).digest("hex").slice(0, 16);
        const key = `check:${task.checkKind}:${digest}`;
        return {
          key,
          labels: [],
          /** An open security problem is not for a public page. */
          localOnly: task.localOnly || task.checkKind === CheckKind.SECURITY,
          seen: key,
          source: `check:${task.checkKind}`,
          text: task.description.slice(0, MAX_SOURCE_TEXT),
          title: task.title,
          url: null
        };
      });
  }

  /** `null` when nothing new has come in, and then no model is asked. */
  async function triage(project: Project, worker: Worker): Promise<Result<ReportWork | null>> {
    const slug = repositorySlug(project.remoteUrl);
    const [error, reported] = slug ? await issues(slug) : [null, []];
    if (error) return [error, null];
    const fresh = [...checkResults(project.id), ...reported]
      .filter(
        ({ key, seen, url }) =>
          !(
            routines.hasCard(project.id, RoutineKind.TRIAGE, key) ||
            routines.hasCard(project.id, RoutineKind.TRIAGE, seen) ||
            (url !== null && routines.isOnBoard(url))
          )
      )
      .slice(0, MAX_SOURCES);
    if (fresh.length === 0) return [null, null];
    const modulePaths = project.modules.map((module) => module.path);
    return [
      null,
      {
        prompt: triagePrompt({
          existing: openTasks(project.id).map((task) => task.title),
          modules: modulePaths,
          sources: fresh.map(({ labels, source, text, title }) => ({ labels, source, text, title }))
        }),
        save(run, drafts) {
          const mayAdd = worker.permissions.includes("add-cards");
          const cards = (mayAdd ? drafts : []).flatMap((draft): Array<KeyedCard> => {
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
          return routines.addCards(run, RoutineKind.TRIAGE, {
            cards: cards.slice(0, MAX_CARDS[RoutineKind.TRIAGE]),
            repeat: Repeat.NEVER,
            seen: fresh.map((source) => source.seen)
          });
        }
      }
    ];
  }

  return {
    async work(kind: RoutineKind, project: Project, worker: Worker): Promise<Result<ReportWork | null>> {
      if (kind === RoutineKind.COVERAGE) return [null, coverage(project)];
      if (kind === RoutineKind.DEAD_CODE) return [null, deadCode(project)];
      return triage(project, worker);
    }
  };
}
