import type { GateStep } from "@szumworks/shared/project";
import type { AgentResult, RunTask } from "@szumworks/shared/run";
import { redactSecrets } from "@szumworks/shared/task-prompt";
import i18next from "i18next";

/** GitHub takes 65536 characters. */
const MAX_BODY = 60_000;

function section(title: string, lines: Array<string>): Array<string> {
  return lines.length > 0 ? [`## ${title}\n\n${lines.join("\n")}`] : [];
}

/** What the world sees. A task kept on this machine gives away nothing but the change itself. */
export function pullRequestText(
  task: RunTask,
  { gate, review, env }: { gate: ReadonlyArray<GateStep>; review: AgentResult | null; env: Record<string, string> }
): { title: string; body: string } {
  if (task.localOnly) {
    return { body: i18next.t("pullRequest:neutralBody"), title: i18next.t("pullRequest:neutralTitle") };
  }
  const criteria = task.criteria.map((criterion, index) => {
    const judged = review?.criteria.find((item) => item.criterion === index + 1);
    const evidence = judged ? judged.evidence : i18next.t("pullRequest:notJudged");
    return `- [${judged?.met ? "x" : " "}] ${criterion}\n  ${evidence}`;
  });
  const notes = (review?.findings ?? []).map((finding) => {
    const where = finding.file ? `\`${finding.file}${finding.line === null ? "" : `:${finding.line}`}\` ` : "";
    return `- ${where}${finding.text}`;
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
