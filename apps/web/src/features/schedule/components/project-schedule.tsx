import { Alert, AlertDescription, Button, Table, TableBody, TableCell, TableRow } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import { ROUTINE_INTERVALS } from "@szumworks/shared/constants/routine";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { Link } from "@tanstack/react-router";
import { InfoIcon, PlayIcon, PowerOffIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { formatTime } from "../utils/labels";
import { CheckStateBadge } from "./check-state-badge";
import { RoutineMember } from "./routine-member";
import { ScheduleDialog, type ScheduleDialogProps } from "./schedule-dialog";
import { ScheduleHeader } from "./schedule-header";

/** In a narrow window a row becomes a block, with its run button in the corner. */
const ROW = "max-md:relative max-md:flex max-md:flex-col max-md:items-start max-md:gap-2 max-md:py-4";
const CELL = "max-md:p-0";
const NAME = "whitespace-normal max-md:p-0 max-md:pe-10";
const NEXT = "text-muted-foreground max-md:hidden";
const HEADER = "max-md:hidden";
const RUN = "max-md:absolute max-md:end-0 max-md:top-3";

type CheckItemProps = {
  check: Check;
  projectName: string;
  onRun(): void;
};

function LastResult({ check }: Pick<CheckItemProps, "check">) {
  const { t } = useTranslation(["schedule", "common"]);
  if (!check.outcome && !check.running) return <span className="text-small">{t("never")}</span>;

  return (
    <div className="flex items-center gap-3">
      <CheckStateBadge check={check} className={check.enabled || check.running ? undefined : "opacity-50"} />
      {check.running ? null : <span className="text-small">{formatTime(check.lastRunAt)}</span>}
      {check.runningSince ? (
        <span className="text-small tabular-nums">
          <Elapsed since={check.runningSince}>{(duration) => t("common:since", { duration })}</Elapsed>
        </span>
      ) : null}
    </div>
  );
}

/** Leads to where the problem is dealt with: the team for an outdated agent name, otherwise the task. */
function ProblemLink({ check }: Pick<CheckItemProps, "check">) {
  const { t } = useTranslation("schedule");

  if (check.kind === CheckKind.NAMES && check.outcome === CheckOutcome.PROBLEM) {
    return (
      <Button asChild size="sm" variant="ghost">
        <Link params={{ projectId: check.projectId }} to="/projects/$projectId/team">
          {t("viewTeam")}
        </Link>
      </Button>
    );
  }
  if (!check.taskId) return null;

  return (
    <Button asChild size="sm" variant="ghost">
      <Link search={{ task: check.taskId }} to="/tasks">
        {t("openTask")}
      </Link>
    </Button>
  );
}

function CheckItem({ check, projectName, onRun }: CheckItemProps) {
  const { t } = useTranslation("schedule");
  const interval = CHECK_INTERVALS.find((minutes) => minutes === check.intervalMinutes);
  const frequency = interval ? t(`intervals.${interval}`) : "–";

  return (
    <TableRow className={ROW}>
      <TableCell className={NAME}>
        {t(`checks.${check.kind}`)}
        {check.outcome === CheckOutcome.UNKNOWN ? <div className="text-mute wrap-anywhere">{check.message}</div> : null}
      </TableCell>
      <TableCell className={cn(CELL, !check.enabled && "text-muted-foreground")}>
        {check.enabled ? frequency : t("disabled")}
      </TableCell>
      <TableCell className={CELL}>
        <LastResult check={check} />
      </TableCell>
      <TableCell className={NEXT}>{check.enabled ? formatTime(check.nextRunAt) : "–"}</TableCell>
      <TableCell className={CELL}>
        <div className="flex items-center justify-end gap-2">
          <ProblemLink check={check} />
          <Button
            aria-label={t("runNowLabel", { label: `${t(`checks.${check.kind}`)}, ${projectName}` })}
            className={RUN}
            loading={check.running}
            onClick={onRun}
            size="icon-sm"
            title={t("runNow")}
            variant="ghost"
          >
            <PlayIcon />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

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

type ProjectScheduleProps = Omit<ScheduleDialogProps, "project"> & {
  project: Pick<Project, "enabled" | "id" | "name">;
  factoryEnabled: boolean;
  onRunCheck(check: Check): void;
  onRunRoutine(routine: Routine): void;
};

/** The checks and the recurring work of one project, changed in a dialog. */
export function ProjectSchedule({ factoryEnabled, onRunCheck, onRunRoutine, ...schedule }: ProjectScheduleProps) {
  const { project, checks, routines, members, pending, onAddHunter } = schedule;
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
        action={<ScheduleDialog {...schedule} />}
        title={enabled === 0 ? t("headline.none") : t("headline.some", { enabled, total: checks.length })}
      >
        <Table aria-label={t("dialog.checks")}>
          <ScheduleHeader className={HEADER} columns={[t("check"), t("frequency"), t("lastResult"), t("nextCheck")]} />
          <TableBody>
            {checks.map((check) => (
              <CheckItem check={check} key={check.kind} onRun={() => onRunCheck(check)} projectName={project.name} />
            ))}
          </TableBody>
        </Table>
      </Section>

      <Section title={t("routinesTitle")}>
        {project.enabled && !factoryEnabled ? (
          <Alert>
            <InfoIcon />
            <AlertDescription>
              <Trans components={{ foremanLink: <Link to="/team/foreman" /> }} i18nKey="factoryOff" t={t} />
            </AlertDescription>
          </Alert>
        ) : null}
        <Table aria-label={t("routinesTitle")}>
          <ScheduleHeader
            className={HEADER}
            columns={[t("routine"), t("frequency"), t("member"), t("lastStart"), t("nextRoutine")]}
          />
          <TableBody>
            {routines.map((routine) => {
              const label = `${t(`routines.${routine.kind}.title`)}, ${project.name}`;
              const interval = ROUTINE_INTERVALS.find((days) => days === routine.intervalDays);
              const frequency = interval ? t(`days.${interval}`) : "–";
              return (
                <TableRow className={ROW} key={routine.kind}>
                  <TableCell className={NAME}>
                    <div className="font-medium">{t(`routines.${routine.kind}.title`)}</div>
                    <div className="text-mute">{t(`routines.${routine.kind}.result`)}</div>
                    {routine.message ? (
                      <div className="text-body-sm text-warning-text wrap-anywhere">{routine.message}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className={cn(CELL, !routine.enabled && "text-muted-foreground")}>
                    {routine.enabled ? frequency : t("disabled")}
                  </TableCell>
                  <TableCell className={CELL}>
                    <RoutineMember
                      label={label}
                      members={members}
                      onAddHunter={onAddHunter}
                      pending={pending}
                      routine={routine}
                    />
                  </TableCell>
                  <TableCell className={CELL}>
                    {routine.runId ? (
                      <Link
                        className="text-primary-text hover:underline"
                        params={{ runId: routine.runId }}
                        to="/runs/$runId"
                      >
                        {formatTime(routine.lastRunAt)}
                      </Link>
                    ) : (
                      <span className="text-small">
                        {routine.lastRunAt ? formatTime(routine.lastRunAt) : t("never")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className={NEXT}>{routine.enabled ? formatTime(routine.nextRunAt) : "–"}</TableCell>
                  <TableCell className={cn(CELL, "text-end")}>
                    <Button
                      aria-label={t("runNowLabel", { label })}
                      className={RUN}
                      disabled={pending}
                      onClick={() => onRunRoutine(routine)}
                      size="icon-sm"
                      title={t("runNow")}
                      variant="ghost"
                    >
                      <PlayIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Section>
    </div>
  );
}
