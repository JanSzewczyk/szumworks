import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { useTranslation } from "react-i18next";

import { BuiltInProjects } from "~/components/ui/built-in-projects";

type GuardProjectsProps = {
  projects: Array<Project>;
  checks: Array<Check>;
  /** The project whose guard is being switched on or off. */
  switchingId: string | null;
  onSwitch(project: Project, enabled: boolean): void;
};

/** What the guard checks in every project. Its switch turns all checks of the project on or off. */
export function GuardProjects({ projects, checks, switchingId, onSwitch }: GuardProjectsProps) {
  const { t } = useTranslation(["guard", "schedule"]);

  function enabledIn({ id }: Project): Array<Check> {
    return checks.filter((check) => check.projectId === id && check.enabled);
  }

  function checksOf(project: Project): string {
    const part = enabledIn(project).length;
    const total = checks.filter((check) => check.projectId === project.id).length;
    return part > 0 ? t("partOf", { part, total }) : t("noChecks");
  }

  function mostOften(project: Project): string {
    const shortest = Math.min(...enabledIn(project).map((check) => check.intervalMinutes));
    const interval = CHECK_INTERVALS.find((minutes) => minutes === shortest);
    return interval ? t(`schedule:intervals.${interval}`) : "–";
  }

  return (
    <BuiltInProjects
      columns={[
        { text: checksOf, title: t("checks") },
        { text: mostOften, title: t("mostOften") }
      ]}
      isEnabled={(project) => enabledIn(project).length > 0}
      onSwitch={onSwitch}
      page="/team/guard"
      projects={projects}
      switchingId={switchingId}
      switchLabel={({ name }) => t("enabledIn", { name })}
    />
  );
}
