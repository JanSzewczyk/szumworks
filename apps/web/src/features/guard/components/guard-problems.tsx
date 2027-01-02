import { Button } from "@szum-tech/design-system";
import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { type WorkEntry, WorkTable } from "~/features/work";
import type { FoundProblem } from "../utils/guard-overview";

type GuardProblemsProps = {
  problems: Array<FoundProblem>;
};

/** What the checks found, each with the task that deals with it. */
export function GuardProblems({ problems }: GuardProblemsProps) {
  const { t } = useTranslation(["guard", "checks", "schedule"]);

  function entryOf({ check, projectName }: FoundProblem): WorkEntry {
    const title = t(`checks:titles.${check.kind}`);
    return {
      key: `${check.projectId}:${check.kind}`,
      priority: CHECK_PRIORITIES[check.kind],
      projectName,
      state: { phase: "problem", text: check.message || t("schedule:outcomes.problem") },
      title,
      ...(check.taskId === null
        ? {}
        : {
            end: (
              <Button asChild size="sm" variant="outline">
                <Link
                  aria-label={t("openTaskOf", { check: title, project: projectName })}
                  search={{ task: check.taskId }}
                  to="/tasks"
                >
                  {t("schedule:openTask")}
                </Link>
              </Button>
            ),
            taskId: check.taskId
          })
    };
  }

  return (
    <WorkTable
      entries={problems.map(entryOf)}
      heading={t("schedule:check")}
      label={t("problems")}
      nothing={t("noProblems")}
    />
  );
}
