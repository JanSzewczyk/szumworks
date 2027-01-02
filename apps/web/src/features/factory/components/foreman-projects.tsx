import {
  Button,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Section } from "~/components/ui/section";
import { LINE_ORDER } from "~/features/projects";

/** A phone has room only for what is changed here. */
const WIDE = "max-md:hidden";

/** The button that opens the dialog of a project, where focus goes back to. */
export function changeButtonId(projectId: string): string {
  return `foreman-project-${projectId}`;
}

type ForemanProjectsProps = {
  projects: Array<Project>;
  routines: Array<Routine>;
  /** The project that is being switched on or off. */
  switchingId: string | null;
  onSwitch(project: Project, enabled: boolean): void;
};

/** What the foreman does in every project. The switch is saved at once, the rest is changed in a dialog. */
export function ForemanProjects({ projects, routines, switchingId, onSwitch }: ForemanProjectsProps) {
  const { t } = useTranslation(["factory", "common", "tasks"]);

  return (
    <Section hint={t("projects.hint")} title={t("common:projects")}>
      {projects.length === 0 ? (
        <p className="text-mute">{t("common:noProjects")}</p>
      ) : (
        <Table aria-label={t("common:projects")} className="md:table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="md:w-1/4">{t("common:project")}</TableHead>
              <TableHead className="md:w-1/8">{t("projects.enabled")}</TableHead>
              <TableHead className={WIDE}>{t("projects.lines")}</TableHead>
              <TableHead className={WIDE}>{t("projects.routines")}</TableHead>
              <TableHead className="md:w-1/8">
                <span className="sr-only">{t("common:actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((project) => {
              const own = routines.filter((routine) => routine.projectId === project.id);
              const enabled = own.filter((routine) => routine.enabled).length;
              const lines = LINE_ORDER.filter((line) => project.lines[line].enabled).map((line) =>
                t(`tasks:lines.${line}`)
              );
              return (
                <TableRow key={project.id}>
                  <TableCell className="font-medium wrap-anywhere whitespace-normal">{project.name}</TableCell>
                  <TableCell>
                    <Switch
                      aria-label={t("projects.enabledIn", { name: project.name })}
                      checked={project.enabled}
                      disabled={switchingId === project.id}
                      onCheckedChange={(next) => onSwitch(project, next)}
                    />
                  </TableCell>
                  <TableCell className={`${WIDE} text-muted-foreground whitespace-normal`}>
                    {lines.length > 0 ? lines.join(", ") : t("projects.noLines")}
                  </TableCell>
                  <TableCell className={`${WIDE} text-muted-foreground`}>
                    {enabled > 0 ? t("projects.routinesOf", { enabled, total: own.length }) : t("projects.noRoutines")}
                  </TableCell>
                  <TableCell className="text-end">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        aria-label={t("projects.changeIn", { name: project.name })}
                        id={changeButtonId(project.id)}
                        resetScroll={false}
                        search={{ project: project.id, tab: "config" }}
                        to="/team/foreman"
                      >
                        {t("projects.change")}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
