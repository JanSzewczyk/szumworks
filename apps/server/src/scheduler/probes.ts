import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { GateStatus } from "@szumworks/shared/types/project";
import i18next from "i18next";
import { z } from "zod";

import type { GateRunner } from "#catalog/gate";
import { git } from "#catalog/git";
import { checkNames } from "#catalog/name-check";
import type { CatalogRepository } from "#catalog/repository";
import { ciFinding, type Finding, gateFinding, readGithub, redRuns } from "#scheduler/findings";
import { type Gh, repositorySlug } from "#scheduler/github";
import type { TeamRepository } from "#team/repository";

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
const DependabotAlerts = z.array(
  z.object({
    html_url: z.string(),
    security_advisory: z.object({ severity: z.string(), summary: z.string() })
  })
);
const ScanningAlerts = z.array(z.object({ html_url: z.string(), rule: z.object({ description: z.string() }) }));

/** Code scanning that was never set up has no alerts; any other refusal means nothing is known. */
const NOT_SET_UP = /no analysis found|code scanning is not enabled|advanced security must be enabled/i;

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

  async function dependabot(slug: string): Promise<Probe> {
    const [error, pulls] = await readGithub(
      gh,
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
    const [error, red] = await redRuns(gh, slug, branch);
    if (error) return unknown(error.message);
    const finding = ciFinding(red, branch);
    return finding ? problem(finding) : OK;
  }

  async function security(slug: string): Promise<Probe> {
    const [dependencyError, dependencies] = await readGithub(
      gh,
      ["api", `repos/${slug}/dependabot/alerts?state=open&per_page=100`],
      DependabotAlerts
    );
    const [scanningError, scanning] = await readGithub(
      gh,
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
    const finding = gateFinding(project, run);
    return finding ? problem(finding) : OK;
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
