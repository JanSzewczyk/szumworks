import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Task } from "@szumworks/shared/schemas/task";
import { CheckKind } from "@szumworks/shared/types/check";
import { StepStatus } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import type { TaskRepository } from "#board/repository";
import type { CatalogRepository } from "#catalog/repository";
import type { Worktree } from "#engine/worktree";
import { analysisKey, type RoutineRepository } from "#foreman/repository";
import { ciFinding, type Finding, gateFinding, type RedRun, redRuns } from "#scheduler/findings";
import { type Gh, repositorySlug } from "#scheduler/github";

/** The checks whose tasks say what is broken, but not why. The others list all there is to know. */
const EXPLAINED_CHECKS = [CheckKind.CI, CheckKind.GATE] as const;

type ExplainedCheck = (typeof EXPLAINED_CHECKS)[number];

const MAX_LOGS = 3;
const MAX_LOG = 1_000_000;

/** Of the log's end, shown at once; the rest is read from the file. */
const LOG_TAIL = 2000;

type Log = { name: string; text: string };

/** A task of the guard to explain, and where its logs are. */
export type CheckProblem = {
  source: string;
  key: string;
  task: Task;
  finding: Finding;
  /** Files in the checkout, relative to it, and the end of each. */
  logs: Array<{ file: string; end: string }>;
};

type Seen = { finding: Finding | null; readLogs(): Promise<Array<Log>> };

/** `job <tab> step <tab> time text`, as `gh` prints it. The time only makes the log longer. */
function cleanLog(log: string): string {
  return stripVTControlCharacters(log)
    .replaceAll("\uFEFF", "")
    .replace(/\t\d{4}-\d\d-\d\dT[\d:.]+Z /g, "\t");
}

export function createCheckProblems({
  gh,
  projects,
  routines,
  tasks
}: {
  gh: Gh;
  projects: CatalogRepository;
  routines: RoutineRepository;
  tasks: TaskRepository;
}) {
  async function ciLogs(slug: string, red: ReadonlyArray<RedRun>, say: (text: string) => void): Promise<Array<Log>> {
    const logs: Array<Log> = [];
    for (const { id, workflow } of red.slice(0, MAX_LOGS)) {
      const [error, text] = await gh(["run", "view", String(id), "--repo", slug, "--log-failed"]);
      if (error) say(i18next.t("routine:logGone", { reason: error.message, workflow }));
      else if (text.trim()) logs.push({ name: `ci-${id}.txt`, text: cleanLog(text) });
    }
    return logs;
  }

  /** What is broken now, which may be more recent than what the task says. */
  async function look(
    project: Project,
    kind: ExplainedCheck,
    say: (text: string) => void
  ): Promise<Result<Seen> | [Error, null]> {
    if (kind === CheckKind.GATE) {
      const [error, run] = projects.latestRun(project.id);
      if (error) return [error, null];
      const failed = run?.steps.find((step) => step.status === StepStatus.FAILED);
      const logs = failed?.output ? [{ name: "gate.txt", text: stripVTControlCharacters(failed.output) }] : [];
      return [null, { finding: gateFinding(project, run), readLogs: () => Promise.resolve(logs) }];
    }
    const slug = repositorySlug(project.remoteUrl);
    if (!slug) return [null, { finding: null, readLogs: () => Promise.resolve([]) }];
    const [error, red] = await redRuns(gh, slug, project.mainBranch);
    if (error) return [error, null];
    return [null, { finding: ciFinding(red, project.mainBranch), readLogs: () => ciLogs(slug, red, say) }];
  }

  /** The folder is named after the run, so nothing in the repository can stand in its place. It goes with the checkout. */
  function writeLogs(project: Project, tree: Worktree, runId: string, logs: ReadonlyArray<Log>): CheckProblem["logs"] {
    const folder = `szumworks-${runId}`;
    mkdirSync(path.join(tree.folder, folder), { recursive: true });
    return logs.map(({ name, text }) => {
      const shown = redactSecrets(text, project.env).slice(-MAX_LOG);
      const file = `${folder}/${name}`;
      writeFileSync(path.join(tree.folder, file), shown);
      return { end: shown.slice(-LOG_TAIL), file };
    });
  }

  /** The tasks nobody has taken on and whose present problem has not been looked at. */
  return async function checkProblems(
    { project, run, tree }: { project: Project; run: { id: string }; tree: Worktree },
    say: (text: string) => void
  ): Promise<Result<Array<CheckProblem>> | [Error, null]> {
    const found: Array<CheckProblem> = [];
    /** What an interrupted try left. */
    rmSync(path.join(tree.folder, `szumworks-${run.id}`), { force: true, recursive: true });
    for (const kind of EXPLAINED_CHECKS) {
      /** The oldest one, which is the one its check follows. */
      const [task] = tasks.openFromCheck(project.id, kind);
      if (!(task && routines.isEnrichable(task))) continue;
      const [error, seen] = await look(project, kind, say);
      if (error) return [error, null];
      const { finding } = seen;
      /** Repaired since; the check will close the task. */
      if (finding?.problem === undefined || finding.seenOn === undefined) continue;
      const key = analysisKey(kind, task.id, { problem: finding.problem, seenOn: finding.seenOn });
      if (routines.hasCard(project.id, RoutineKind.TRIAGE, key)) continue;
      const logs = writeLogs(project, tree, run.id, await seen.readLogs());
      found.push({ finding, key, logs, source: `check:${kind}`, task });
    }
    return [null, found];
  };
}
