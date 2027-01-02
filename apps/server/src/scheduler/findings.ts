import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { GateRun, Project } from "@szumworks/shared/schemas/project";
import { CheckKind } from "@szumworks/shared/types/check";
import { GateStatus, StepStatus } from "@szumworks/shared/types/project";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import { z } from "zod";

import type { Gh } from "#scheduler/github";

export type Finding = {
  title: string;
  description: string;
  criteria: Array<string>;
  priority: TaskPriority;
  /** What is broken, without the run or the commit it was seen on: the same problem seen again has the same one. */
  problem?: string;
  /** The runs or the commit it was seen on. The same step may fail there for another reason. */
  seenOn?: string;
};

const Workflows = z.array(z.object({ id: z.number(), name: z.string(), path: z.string() }));
const Runs = z.array(
  z.object({ conclusion: z.string(), databaseId: z.number().int(), event: z.string(), url: z.string() })
);
const Outcome = { conclusion: z.string().nullable(), name: z.string() };
const Jobs = z.object({ jobs: z.array(z.object({ ...Outcome, steps: z.array(z.object(Outcome)).optional() })) });

const RED = new Set<string | null>(["failure", "timed_out", "startup_failure"]);
const SAYS_NOTHING = new Set(["cancelled", "skipped", "stale"]);

/** GitHub's own Dependabot jobs, not the project's CI. */
const DEPENDABOT_JOBS = "dynamic/dependabot/";

/** `--branch` matches the head branch's name, so a pull request from a fork's `main` would count. */
const FROM_PULL_REQUEST = new Set(["pull_request", "pull_request_target"]);

const OUTPUT_TAIL = 2000;

/** Reads JSON from `gh`. */
export async function readGithub<T>(
  gh: Gh,
  args: Array<string>,
  schema: z.ZodType<T>
): Promise<Result<T> | [Error, null]> {
  const [error, output] = await gh(args);
  if (error) return [error, null];
  try {
    return [null, schema.parse(JSON.parse(output))];
  } catch (parseError) {
    return [new Error(i18next.t("errors:githubUnknownFormat"), { cause: parseError }), null];
  }
}

/** The latest run of a workflow on the main branch, when it failed. */
export type RedRun = { id: number; workflow: string; url: string; failed: Array<string> };

export async function redRuns(gh: Gh, slug: string, branch: string): Promise<Result<Array<RedRun>> | [Error, null]> {
  const [error, workflows] = await readGithub(
    gh,
    ["workflow", "list", "--repo", slug, "--json", "id,name,path"],
    Workflows
  );
  if (error) return [error, null];
  const red: Array<RedRun> = [];
  for (const workflow of workflows.filter((item) => !item.path.startsWith(DEPENDABOT_JOBS))) {
    const [runsError, runs] = await readGithub(
      gh,
      ["run", "list", "--repo", slug, "--branch", branch, "--workflow", String(workflow.id)].concat([
        "--status",
        "completed",
        "--limit",
        "20",
        "--json",
        "conclusion,databaseId,event,url"
      ]),
      Runs
    );
    if (runsError) return [runsError, null];
    const latest = runs.find((item) => !(SAYS_NOTHING.has(item.conclusion) || FROM_PULL_REQUEST.has(item.event)));
    if (!(latest && RED.has(latest.conclusion))) continue;
    /** Without the jobs the same failure would look like another one, so then nothing is known. */
    const [jobsError, answer] = await readGithub(
      gh,
      ["run", "view", String(latest.databaseId), "--repo", slug, "--json", "jobs"],
      Jobs
    );
    if (jobsError) return [jobsError, null];
    const failed = answer.jobs
      .filter((job) => RED.has(job.conclusion))
      .flatMap((job) => {
        const steps = (job.steps ?? []).filter((step) => RED.has(step.conclusion));
        return steps.length > 0 ? steps.map((step) => `${job.name} / ${step.name}`) : [job.name];
      });
    red.push({ failed, id: latest.databaseId, url: latest.url, workflow: workflow.name });
  }
  return [null, red];
}

/** The same failures in the same words, in whatever order GitHub lists them. */
function problemOf(red: ReadonlyArray<RedRun>): string {
  const failures = red.flatMap(({ failed, workflow }) => [workflow, ...failed.map((step) => `${workflow} / ${step}`)]);
  return JSON.stringify(failures.toSorted((a, b) => a.localeCompare(b)));
}

export function ciFinding(red: ReadonlyArray<RedRun>, branch: string): Finding | null {
  if (red.length === 0) return null;
  return {
    criteria: [i18next.t("checks:ci.criterion", { branch })],
    description: red.map(({ url, workflow }) => `- ${workflow}: ${url}`).join("\n"),
    priority: CHECK_PRIORITIES[CheckKind.CI],
    problem: problemOf(red),
    seenOn: JSON.stringify(red.map(({ id }) => id).toSorted((a, b) => a - b)),
    title: i18next.t("checks:ci.title", { branch })
  };
}

export function gateFinding(project: Project, run: GateRun | null): Finding | null {
  if (run?.status !== GateStatus.FAILED) return null;
  const failed = run.steps.find((step) => step.status === StepStatus.FAILED);
  const commit = run.commit.slice(0, 7);
  return {
    criteria: [i18next.t("checks:gate.criterion", { branch: project.mainBranch })],
    description: failed
      ? `${i18next.t("checks:gate.failedStep", { command: failed.command, commit, cwd: failed.cwd })}\n\n\`\`\`\n${redactSecrets(failed.output, project.env).slice(-OUTPUT_TAIL)}\n\`\`\``
      : i18next.t("checks:gate.failed", { commit }),
    priority: CHECK_PRIORITIES[CheckKind.GATE],
    problem: JSON.stringify(failed ? [failed.cwd, failed.command] : []),
    seenOn: run.commit,
    title: i18next.t("checks:gate.title", { branch: project.mainBranch })
  };
}
