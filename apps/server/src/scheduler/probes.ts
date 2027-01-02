import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { GateStatus, StepStatus } from "@szumworks/shared/types/project";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import { z } from "zod";

import type { GateRunner } from "#catalog/gate";
import { git } from "#catalog/git";
import { checkNames } from "#catalog/name-check";
import type { CatalogRepository } from "#catalog/repository";
import { type Gh, repositorySlug } from "#scheduler/github";
import type { TeamRepository } from "#team/repository";

type Finding = { title: string; description: string; criteria: Array<string>; priority: TaskPriority };

export type Probe =
  { outcome: "ok" } | { outcome: "problem"; finding: Finding } | { outcome: "unknown"; reason: string };

export type Probes = (project: Project, kind: CheckKind) => Promise<Probe>;

const OK: Probe = { outcome: CheckOutcome.OK };

function unknown(reason: string): Probe {
  return { outcome: CheckOutcome.UNKNOWN, reason };
}

function problem(finding: Finding): Probe {
  return { finding, outcome: CheckOutcome.PROBLEM };
}

const PullRequests = z.array(z.object({ number: z.number(), title: z.string(), url: z.string() }));
const Workflows = z.array(z.object({ id: z.number(), name: z.string(), path: z.string() }));
const Runs = z.array(z.object({ conclusion: z.string(), event: z.string(), url: z.string() }));
const DependabotAlerts = z.array(
  z.object({
    html_url: z.string(),
    security_advisory: z.object({ severity: z.string(), summary: z.string() })
  })
);
const ScanningAlerts = z.array(z.object({ html_url: z.string(), rule: z.object({ description: z.string() }) }));

const RED = new Set(["failure", "timed_out", "startup_failure"]);
const SAYS_NOTHING = new Set(["cancelled", "skipped", "stale"]);

/** GitHub's own Dependabot jobs, not the project's CI. */
const DEPENDABOT_JOBS = "dynamic/dependabot/";

/** `--branch` matches the head branch's name, so a pull request from a fork's `main` would count. */
const FROM_PULL_REQUEST = new Set(["pull_request", "pull_request_target"]);

/** Code scanning that was never set up has no alerts; any other refusal means nothing is known. */
const NOT_SET_UP = /no analysis found|code scanning is not enabled|advanced security must be enabled/i;

const OUTPUT_TAIL = 2000;

/** One page of GitHub's answer; a full one means there may be more. */
const PAGE = 100;

function count(length: number): string {
  return length >= PAGE ? `${PAGE}+` : String(length);
}

export function createProbes(options: {
  gh: Gh;
  gate: GateRunner;
  repository: CatalogRepository;
  team: TeamRepository;
  catalog(): AgentCatalog;
}): Probes {
  const { gh, gate, repository, team, catalog } = options;

  async function read<T>(args: Array<string>, schema: z.ZodType<T>): Promise<Result<T> | [Error, null]> {
    const [error, output] = await gh(args);
    if (error) return [error, null];
    try {
      return [null, schema.parse(JSON.parse(output))];
    } catch (parseError) {
      return [new Error(i18next.t("errors:githubUnknownFormat"), { cause: parseError }), null];
    }
  }

  async function dependabot(slug: string): Promise<Probe> {
    const [error, pulls] = await read(
      ["pr", "list", "--repo", slug, "--author", "app/dependabot", "--state", "open"].concat([
        "--limit",
        "100",
        "--json",
        "number,title,url"
      ]),
      PullRequests
    );
    if (error) return unknown(error.message);
    if (pulls.length === 0) {
      /** With `--author`, `gh` answers an unreadable repository with an empty list, so ask for it by name. */
      const [accessError] = await gh(["api", `repos/${slug}`, "--jq", ".id"]);
      return accessError ? unknown(accessError.message) : OK;
    }
    return problem({
      criteria: [i18next.t("checks:dependabot.criterion")],
      description: pulls.map((pull) => `- #${pull.number} ${pull.title} ${pull.url}`).join("\n"),
      priority: CHECK_PRIORITIES[CheckKind.DEPENDABOT],
      title: i18next.t("checks:dependabot.title", { total: count(pulls.length) })
    });
  }

  async function ci(slug: string, branch: string): Promise<Probe> {
    const [error, workflows] = await read(["workflow", "list", "--repo", slug, "--json", "id,name,path"], Workflows);
    if (error) return unknown(error.message);
    const red: Array<string> = [];
    for (const workflow of workflows.filter((item) => !item.path.startsWith(DEPENDABOT_JOBS))) {
      const [runsError, runs] = await read(
        ["run", "list", "--repo", slug, "--branch", branch, "--workflow", String(workflow.id)].concat([
          "--status",
          "completed",
          "--limit",
          "20",
          "--json",
          "conclusion,event,url"
        ]),
        Runs
      );
      if (runsError) return unknown(runsError.message);
      const latest = runs.find((item) => !(SAYS_NOTHING.has(item.conclusion) || FROM_PULL_REQUEST.has(item.event)));
      if (latest && RED.has(latest.conclusion)) red.push(`- ${workflow.name}: ${latest.url}`);
    }
    if (red.length === 0) return OK;
    return problem({
      criteria: [i18next.t("checks:ci.criterion", { branch })],
      description: red.join("\n"),
      priority: CHECK_PRIORITIES[CheckKind.CI],
      title: i18next.t("checks:ci.title", { branch })
    });
  }

  async function security(slug: string): Promise<Probe> {
    const [dependencyError, dependencies] = await read(
      ["api", `repos/${slug}/dependabot/alerts?state=open&per_page=100`],
      DependabotAlerts
    );
    const [scanningError, scanning] = await read(
      ["api", `repos/${slug}/code-scanning/alerts?state=open&per_page=100`],
      ScanningAlerts
    );
    const lines = [
      ...(dependencies ?? []).map(
        ({ html_url, security_advisory: { severity, summary } }) => `- [${severity}] ${summary} ${html_url}`
      ),
      ...(scanning ?? []).map(
        ({ html_url, rule }) => `- [${i18next.t("checks:security.code")}] ${rule.description} ${html_url}`
      )
    ];
    if (lines.length > 0) {
      return problem({
        criteria: [i18next.t("checks:security.criterion")],
        description: lines.join("\n"),
        priority: CHECK_PRIORITIES[CheckKind.SECURITY],
        title: i18next.t("checks:security.title", { total: count(lines.length) })
      });
    }
    if (dependencyError) return unknown(dependencyError.message);
    if (scanningError && !NOT_SET_UP.test(scanningError.message)) return unknown(scanningError.message);
    return OK;
  }

  async function freshGate(project: Project): Promise<Probe> {
    if (project.remoteUrl) {
      const [error] = await git(project.path, ["fetch", "--quiet", "origin", project.mainBranch]);
      if (error) return unknown(error.message);
    }
    const [startError] = await gate.start(project);
    if (startError && !startError.isAlreadyExists) return unknown(startError.message);
    await gate.wait(project.id);
    const [runError, run] = repository.latestRun(project.id);
    if (runError) return unknown(runError.message);
    if (!run || run.status === GateStatus.INTERRUPTED || run.status === GateStatus.RUNNING) {
      return unknown(i18next.t("checks:gate.interrupted"));
    }
    if (run.status === GateStatus.PASSED) return OK;
    const failed = run.steps.find((step) => step.status === StepStatus.FAILED);
    const commit = run.commit.slice(0, 7);
    return problem({
      criteria: [i18next.t("checks:gate.criterion", { branch: project.mainBranch })],
      description: failed
        ? `${i18next.t("checks:gate.failedStep", { command: failed.command, commit, cwd: failed.cwd })}\n\n\`\`\`\n${redactSecrets(failed.output, project.env).slice(-OUTPUT_TAIL)}\n\`\`\``
        : i18next.t("checks:gate.failed", { commit }),
      priority: CHECK_PRIORITIES[CheckKind.GATE],
      title: i18next.t("checks:gate.title", { branch: project.mainBranch })
    });
  }

  function names(project: Project): Probe {
    const current = catalog();
    const [error, members] = team.team(project, current);
    if (error) return unknown(error.message);
    const findings = checkNames(project, members, current);
    if (findings.length === 0) return OK;
    return problem({
      criteria: [i18next.t("checks:names.criterion")],
      description: findings
        .map(({ name, place, suggestions }) => {
          const proposal =
            suggestions.length > 0
              ? `, ${i18next.t("checks:names.suggestion", { names: suggestions.join(", ") })}`
              : "";
          return `- ${name} (${place})${proposal}`;
        })
        .join("\n"),
      priority: CHECK_PRIORITIES[CheckKind.NAMES],
      title: i18next.t("checks:names.title", { total: findings.length })
    });
  }

  return async (project, kind) => {
    if (kind === CheckKind.GATE) return freshGate(project);
    if (kind === CheckKind.NAMES) return names(project);
    const slug = repositorySlug(project.remoteUrl);
    if (!slug) return unknown(i18next.t("errors:noGithubRepository"));
    if (kind === CheckKind.CI) return ci(slug, project.mainBranch);
    return kind === CheckKind.SECURITY ? security(slug) : dependabot(slug);
  };
}
