import { type AgentResult, AgentStatus, type Finding, FindingSeverity } from "@szumworks/shared/run";
import type { Result } from "@szumworks/shared/service-error";
import i18next from "i18next";
import { z } from "zod";
import type { Gh } from "#scheduler/github";

const SwitchSchema = z.object({ status: z.string() }).nullish();

const RepositorySchema = z.object({
  allow_merge_commit: z.boolean().optional(),
  allow_rebase_merge: z.boolean().optional(),
  allow_squash_merge: z.boolean().optional(),
  default_branch: z.string(),
  delete_branch_on_merge: z.boolean().optional(),
  private: z.boolean(),
  security_and_analysis: z
    .object({
      dependabot_security_updates: SwitchSchema,
      secret_scanning: SwitchSchema,
      secret_scanning_push_protection: SwitchSchema
    })
    .nullish()
});

const RulesSchema = z.array(z.object({ type: z.string() }));
const ProtectionSchema = z.object({
  allow_deletions: z.object({ enabled: z.boolean() }).optional(),
  allow_force_pushes: z.object({ enabled: z.boolean() }).optional(),
  required_pull_request_reviews: z.unknown().optional(),
  required_status_checks: z.unknown().optional()
});
const WorkflowSchema = z.object({
  can_approve_pull_request_reviews: z.boolean(),
  default_workflow_permissions: z.string()
});
const ReportingSchema = z.object({ enabled: z.boolean() });
const ScanningSchema = z.object({ state: z.string() });

type Answer<T> = { kind: "read"; value: T } | { kind: "absent" } | { kind: "unreadable" };

const NOT_FOUND = /HTTP 404/i;

function finding(severity: FindingSeverity, text: string): Finding {
  return { file: null, line: null, severity, text };
}

/**
 * Compares the repository's settings with what the factory expects of them. The server asks GitHub itself, reads
 * only, and no model takes part: agents never get to GitHub, and a list of settings needs no judgement.
 */
export async function auditRepository(gh: Gh, slug: string): Promise<Result<AgentResult>> {
  async function read<T>(path: string, schema: z.ZodType<T>): Promise<Answer<T>> {
    const [error, output] = await gh(["api", path]);
    if (error) return NOT_FOUND.test(error.message) ? { kind: "absent" } : { kind: "unreadable" };
    try {
      return { kind: "read", value: schema.parse(JSON.parse(output)) };
    } catch {
      return { kind: "unreadable" };
    }
  }

  const [repositoryError, output] = await gh(["api", `repos/${slug}`]);
  if (repositoryError) return [repositoryError, null];
  const repository = RepositorySchema.parse(JSON.parse(output));
  const branch = repository.default_branch;
  const branchPath = encodeURIComponent(branch);

  /** An empty answer with no error means yes here. */
  const [alertsError] = await gh(["api", `repos/${slug}/vulnerability-alerts`]);
  const rules = await read(`repos/${slug}/rules/branches/${branchPath}`, RulesSchema);
  const protection = await read(`repos/${slug}/branches/${branchPath}/protection`, ProtectionSchema);
  const workflow = await read(`repos/${slug}/actions/permissions/workflow`, WorkflowSchema);
  const scanning = await read(`repos/${slug}/code-scanning/default-setup`, ScanningSchema);
  const reporting: Answer<{ enabled: boolean }> = repository.private
    ? { kind: "absent" }
    : await read(`repos/${slug}/private-vulnerability-reporting`, ReportingSchema);

  const findings: Array<Finding> = [];
  const unreadable: Array<string> = [];
  const { BLOCKING, MINOR } = FindingSeverity;

  const types = new Set(rules.kind === "read" ? rules.value.map((rule) => rule.type) : []);
  const classic = protection.kind === "read" ? protection.value : null;
  if (rules.kind === "unreadable" && !classic) {
    unreadable.push(i18next.t("audit:areas.branch"));
  } else if (types.size === 0 && !classic) {
    findings.push(finding(BLOCKING, i18next.t("audit:branchUnprotected", { branch })));
  } else {
    if (!(types.has("pull_request") || classic?.required_pull_request_reviews)) {
      findings.push(finding(MINOR, i18next.t("audit:noPullRequest", { branch })));
    }
    if (!(types.has("required_status_checks") || classic?.required_status_checks)) {
      findings.push(finding(BLOCKING, i18next.t("audit:noRequiredChecks", { branch })));
    }
    if (!(types.has("non_fast_forward") || classic?.allow_force_pushes?.enabled === false)) {
      findings.push(finding(MINOR, i18next.t("audit:forcePush", { branch })));
    }
  }

  if (alertsError && NOT_FOUND.test(alertsError.message)) {
    findings.push(finding(BLOCKING, i18next.t("audit:noDependencyAlerts")));
  } else if (alertsError) {
    unreadable.push(i18next.t("audit:areas.alerts"));
  }

  const security = repository.security_and_analysis;
  if (security) {
    if (security.dependabot_security_updates?.status === "disabled") {
      findings.push(finding(MINOR, i18next.t("audit:noSecurityUpdates")));
    }
    if (security.secret_scanning?.status === "disabled") {
      findings.push(finding(BLOCKING, i18next.t("audit:noSecretScanning")));
    } else if (security.secret_scanning_push_protection?.status === "disabled") {
      findings.push(finding(MINOR, i18next.t("audit:noPushProtection")));
    }
  } else {
    unreadable.push(i18next.t("audit:areas.secrets"));
  }

  if (workflow.kind === "read") {
    if (workflow.value.default_workflow_permissions === "write") {
      findings.push(finding(BLOCKING, i18next.t("audit:workflowsWrite")));
    }
    if (workflow.value.can_approve_pull_request_reviews) {
      findings.push(finding(MINOR, i18next.t("audit:workflowsApprove")));
    }
  } else {
    unreadable.push(i18next.t("audit:areas.workflows"));
  }

  if (scanning.kind === "read" && scanning.value.state === "not-configured" && !repository.private) {
    findings.push(finding(MINOR, i18next.t("audit:noCodeScanning")));
  } else if (scanning.kind === "unreadable" && !repository.private) {
    unreadable.push(i18next.t("audit:areas.scanning"));
  }
  if (reporting.kind === "read" && !reporting.value.enabled) {
    findings.push(finding(MINOR, i18next.t("audit:noPrivateReports")));
  }

  if (repository.delete_branch_on_merge === false) {
    findings.push(finding(MINOR, i18next.t("audit:branchesStay")));
  }
  const ways = [repository.allow_merge_commit, repository.allow_rebase_merge, repository.allow_squash_merge];
  if (ways.filter(Boolean).length > 1) findings.push(finding(MINOR, i18next.t("audit:manyMergeWays")));

  const conclusion = findings.length === 0 ? i18next.t("audit:allGood") : i18next.t("audit:found", { slug });
  const unread = unreadable.length > 0 ? ` ${i18next.t("audit:unreadable", { areas: unreadable.join(", ") })}` : "";
  return [
    null,
    {
      changedFiles: [],
      criteria: [],
      findings,
      notes: `${conclusion}${unread}`,
      question: null,
      status: AgentStatus.DONE
    }
  ];
}
