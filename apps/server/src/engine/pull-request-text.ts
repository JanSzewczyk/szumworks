import type { GateStep } from "@szumworks/shared/schemas/project";
import type { AgentResult, RunEvidence, RunTask } from "@szumworks/shared/schemas/run";
import { EvidenceKind, FindingSeverity } from "@szumworks/shared/types/run";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";

/** GitHub takes 65536 characters. */
const MAX_BODY = 60_000;

function section(title: string, lines: Array<string>): Array<string> {
  return lines.length > 0 ? [`## ${title}\n\n${lines.join("\n")}`] : [];
}

/** A picture stays on this computer, so its name has to do. */
function shown({ kind, name, ref }: RunEvidence): { name: string; ref: string } {
  return { name, ref: kind === EvidenceKind.SCREENSHOT ? name : ref };
}

/** What the world sees. A task kept on this machine gives away nothing but the change itself. */
export function pullRequestText(
  task: RunTask,
  {
    env,
    evidence,
    gate,
    reviews
  }: {
    gate: ReadonlyArray<GateStep>;
    /** The verdicts of the last round. */
    reviews: ReadonlyArray<AgentResult>;
    evidence: ReadonlyArray<RunEvidence>;
    env: Record<string, string>;
  }
): { title: string; body: string } {
  if (task.localOnly) {
    return { body: i18next.t("pullRequest:neutralBody"), title: i18next.t("pullRequest:neutralTitle") };
  }
  const criteria = task.criteria.map((criterion, index) => {
    const judged = reviews.flatMap((review) => review.criteria).filter((item) => item.criterion === index + 1);
    const proofs = evidence.filter((item) => item.isValid && item.criterion === index + 1);
    const isMet = judged.length > 0 && judged.every((item) => item.met) && proofs.length > 0;
    const lines = [
      ...(judged.length > 0 ? [judged[0]?.evidence ?? ""] : [i18next.t("pullRequest:notJudged")]),
      ...(proofs.length > 0
        ? [...new Set(proofs.map((proof) => i18next.t(`pullRequest:proof.${proof.kind}`, { ...shown(proof) })))]
        : [i18next.t("pullRequest:unproven")])
    ];
    return `- [${isMet ? "x" : " "}] ${criterion}\n${lines.map((text) => `  - ${text.replace(/\s+/g, " ")}`).join("\n")}`;
  });
  const notes = reviews
    .flatMap((review) => review.findings)
    .map((finding) => {
      const where = finding.file ? `\`${finding.file}${finding.line === null ? "" : `:${finding.line}`}\` ` : "";
      const isBlocking = finding.severity === FindingSeverity.BLOCKING;
      return `- ${where}${isBlocking ? i18next.t("pullRequest:blocking", { text: finding.text }) : finding.text}`;
    });
  const body = [
    ...(task.description ? [task.description] : []),
    ...section(i18next.t("pullRequest:criteria"), criteria),
    ...section(
      i18next.t("pullRequest:gate"),
      gate.map((step) => `- \`${step.command}\` (${step.cwd}): ${step.exitCode ?? "-"}`)
    ),
    ...section(i18next.t("pullRequest:notes"), notes)
  ].join("\n\n");
  return { body: redactSecrets(body, env).slice(0, MAX_BODY), title: redactSecrets(task.title, env) };
}
