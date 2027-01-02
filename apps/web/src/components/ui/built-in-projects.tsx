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
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Section } from "./section";

/** A phone has room only for what is changed here. */
const WIDE = "max-md:hidden";

/** The button that opens the dialog of a project, where focus goes back to. */
export function changeButtonId(projectId: string): string {
  return `built-in-project-${projectId}`;
}

type BuiltInProjectsProps = {
  projects: Array<Project>;
  hint?: string;
  /** What is set in the dialog, in short. */
  columns: Array<{ title: string; text(project: Project): string }>;
  /** The page with the table and the dialog. */
  page: "/team/foreman" | "/team/guard";
  isEnabled(project: Project): boolean;
  /** Tells the switch of a project from those of the others. */
  switchLabel(project: Project): string;
  /** The project that is being switched on or off. */
  switchingId: string | null;
  onSwitch(project: Project, enabled: boolean): void;
};

/** What a built-in agent does in every project. The switch is saved at once, the rest is changed in a dialog. */
export function BuiltInProjects({
  projects,
  hint,
  columns,
  page,
  isEnabled,
  switchLabel,
  switchingId,
  onSwitch
}: BuiltInProjectsProps) {
  const { t } = useTranslation("common");

  return (
    <Section {...(hint ? { hint } : {})} title={t("projects")}>
      {projects.length === 0 ? (
        <p className="text-mute">{t("noProjects")}</p>
      ) : (
        <Table aria-label={t("projects")} className="md:table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="md:w-1/4">{t("project")}</TableHead>
              <TableHead className="md:w-1/8">{t("builtIn.enabled")}</TableHead>
              {columns.map(({ title }) => (
                <TableHead className={WIDE} key={title}>
                  {title}
                </TableHead>
              ))}
              <TableHead className="md:w-1/8">
                <span className="sr-only">{t("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((project) => (
              <TableRow key={project.id}>
                <TableCell className="font-medium wrap-anywhere whitespace-normal">{project.name}</TableCell>
                <TableCell>
                  <Switch
                    aria-label={switchLabel(project)}
                    checked={isEnabled(project)}
                    disabled={switchingId === project.id}
                    onCheckedChange={(next) => onSwitch(project, next)}
                  />
                </TableCell>
                {columns.map(({ title, text }) => (
                  <TableCell className={`${WIDE} text-muted-foreground whitespace-normal`} key={title}>
                    {text(project)}
                  </TableCell>
                ))}
                <TableCell className="text-end">
                  <Button asChild size="sm" variant="outline">
                    <Link
                      aria-label={t("builtIn.changeIn", { name: project.name })}
                      id={changeButtonId(project.id)}
                      resetScroll={false}
                      search={{ project: project.id, tab: "config" }}
                      to={page}
                    >
                      {t("builtIn.change")}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}
