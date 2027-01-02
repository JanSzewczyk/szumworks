import { Alert, AlertDescription, Button, Table, TableBody, TableCell, TableRow } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { Link } from "@tanstack/react-router";
import { InfoIcon, PlayIcon, PowerOffIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { CELL, HEADER, NAME, NEXT, ROW, RUN } from "../constants/table";
import { formatTime } from "../utils/labels";
import { CheckStateBadge } from "./check-state-badge";
import { ChangeRoutinesLink, RoutinesTable } from "./routines-table";
import { ScheduleDialog, type ScheduleDialogProps } from "./schedule-dialog";
import { ScheduleHeader } from "./schedule-header";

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
            disabled={check.running}
            loading={check.runningSince !== null}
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

/** The checks of one project, changed in a dialog, and its recurring work, changed at the foreman's. */
export function ProjectSchedule({
  project,
  checks,
  routines,
  members,
  factoryEnabled,
  pending,
  onAddHunter,
  onConfigureCheck,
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
        action={<ScheduleDialog checks={checks} onConfigureCheck={onConfigureCheck} project={project} />}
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

      <Section action={<ChangeRoutinesLink project={project} />} title={t("routinesTitle")}>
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
