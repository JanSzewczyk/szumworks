import { Button, Table, TableBody, TableCell, TableRow } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { CELL, HEADER, NAME, NEXT, ROW, RUN } from "../constants/table";
import { formatTime } from "../utils/labels";
import { CheckStateBadge } from "./check-state-badge";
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
  const { t } = useTranslation(["schedule", "checks"]);
  const interval = CHECK_INTERVALS.find((minutes) => minutes === check.intervalMinutes);
  const frequency = interval ? t(`intervals.${interval}`) : "–";

  return (
    <TableRow className={ROW}>
      <TableCell className={NAME}>
        {t(`checks:titles.${check.kind}`)}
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
            aria-label={t("runNowLabel", { label: `${t(`checks:titles.${check.kind}`)}, ${projectName}` })}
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

type ChecksTableProps = {
  project: Pick<Project, "name">;
  /** Of this project. */
  checks: Array<Check>;
  onRun(check: Check): void;
};

/** What the guard checks in a project, with the last results. */
export function ChecksTable({ project, checks, onRun }: ChecksTableProps) {
  const { t } = useTranslation("schedule");

  return (
    <Table aria-label={t("checksTitle")}>
      <ScheduleHeader className={HEADER} columns={[t("check"), t("frequency"), t("lastResult"), t("nextCheck")]} />
      <TableBody>
        {checks.map((check) => (
          <CheckItem check={check} key={check.kind} onRun={() => onRun(check)} projectName={project.name} />
        ))}
      </TableBody>
    </Table>
  );
}
