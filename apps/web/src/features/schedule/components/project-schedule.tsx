import { Alert, AlertDescription, Button } from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { Link } from "@tanstack/react-router";
import { InfoIcon, PowerOffIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { ChangeLink } from "./change-link";
import { ChecksTable } from "./checks-table";
import { RoutinesTable } from "./routines-table";

type SectionProps = {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
};

function Section({ title, action, children }: SectionProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-heading-h3" id={id}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type ProjectScheduleProps = {
  project: Pick<Project, "enabled" | "id" | "name">;
  /** Of this project. */
  checks: Array<Check>;
  routines: Array<Routine>;
  /** Of this project. */
  members: Array<Member>;
  factoryEnabled: boolean;
  /** A run or the hunter is being started. */
  pending: boolean;
  onAddHunter(): void;
  onRunCheck(check: Check): void;
  onRunRoutine(routine: Routine): void;
};

/** The checks of one project and its recurring work. They are changed on the pages of the guard and the foreman. */
export function ProjectSchedule({
  project,
  checks,
  routines,
  members,
  factoryEnabled,
  pending,
  onAddHunter,
  onRunCheck,
  onRunRoutine
}: ProjectScheduleProps) {
  const { t } = useTranslation("schedule");
  const enabled = checks.filter((check) => check.enabled).length;

  return (
    <div className="flex flex-col gap-10">
      {project.enabled ? null : (
        <Alert>
          <PowerOffIcon />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("projectOff")}
            <Button asChild size="sm" variant="outline">
              <Link
                className="no-underline!"
                params={{ projectId: project.id }}
                search={{ tab: "overview" }}
                to="/projects/$projectId"
              >
                {t("viewProject")}
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Section
        action={<ChangeLink label={t("changeChecks", { name: project.name })} page="/team/guard" project={project} />}
        title={enabled === 0 ? t("headline.none") : t("headline.some", { enabled, total: checks.length })}
      >
        <ChecksTable checks={checks} onRun={onRunCheck} project={project} />
      </Section>

      <Section
        action={
          <ChangeLink label={t("changeRoutines", { name: project.name })} page="/team/foreman" project={project} />
        }
        title={t("routinesTitle")}
      >
        {project.enabled && !factoryEnabled ? (
          <Alert>
            <InfoIcon />
            <AlertDescription>
              <Trans components={{ foremanLink: <Link to="/team/foreman" /> }} i18nKey="factoryOff" t={t} />
            </AlertDescription>
          </Alert>
        ) : null}
        <RoutinesTable
          members={members}
          onAddHunter={onAddHunter}
          onRun={onRunRoutine}
          pending={pending}
          project={project}
          routines={routines}
        />
      </Section>
    </div>
  );
}
