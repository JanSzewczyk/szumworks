import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { useTranslation } from "react-i18next";

import { BuiltInProjects } from "~/components/ui/built-in-projects";
import { LINE_ORDER } from "~/features/projects";

type ForemanProjectsProps = {
  projects: Array<Project>;
  routines: Array<Routine>;
  /** The project that is being switched on or off. */
  switchingId: string | null;
  onSwitch(project: Project, enabled: boolean): void;
};

/** What the foreman does in every project. */
export function ForemanProjects({ projects, routines, switchingId, onSwitch }: ForemanProjectsProps) {
  const { t } = useTranslation(["factory", "tasks"]);

  function linesOf({ lines }: Project): string {
    const enabled = LINE_ORDER.filter((line) => lines[line].enabled).map((line) => t(`tasks:lines.${line}`));
    return enabled.length > 0 ? enabled.join(", ") : t("projects.noLines");
  }

  function routinesOf({ id }: Project): string {
    const own = routines.filter((routine) => routine.projectId === id);
    const enabled = own.filter((routine) => routine.enabled).length;
    return enabled > 0 ? t("projects.routinesOf", { enabled, total: own.length }) : t("projects.noRoutines");
  }

  return (
    <BuiltInProjects
      columns={[
        { text: linesOf, title: t("projects.lines") },
        { text: routinesOf, title: t("projects.routines") }
      ]}
      hint={t("projects.hint")}
      isEnabled={(project) => project.enabled}
      onSwitch={onSwitch}
      page="/team/foreman"
      projects={projects}
      switchingId={switchingId}
      switchLabel={({ name }) => t("projects.enabledIn", { name })}
    />
  );
}
