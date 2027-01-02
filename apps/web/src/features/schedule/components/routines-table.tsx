import { Button, Table, TableBody, TableCell, TableRow } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { ROUTINE_INTERVALS } from "@szumworks/shared/constants/routine";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { RoutineMember } from "~/features/factory";
import { CELL, HEADER, NAME, NEXT, ROW, RUN } from "../constants/table";
import { formatTime } from "../utils/labels";
import { ScheduleHeader } from "./schedule-header";

type ChangeRoutinesLinkProps = {
  project: Pick<Project, "id" | "name">;
};

/** Recurring work is the foreman's, so it is changed on its page. */
export function ChangeRoutinesLink({ project }: ChangeRoutinesLinkProps) {
  const { t } = useTranslation("schedule");

  return (
    <Button asChild size="sm" variant="outline">
      <Link
        aria-label={t("changeRoutines", { name: project.name })}
        search={{ project: project.id, tab: "config" }}
        to="/team/foreman"
      >
        {t("change")}
      </Link>
    </Button>
  );
}

type RoutinesTableProps = {
  project: Pick<Project, "name">;
  routines: Array<Routine>;
  /** Of this project. */
  members: Array<Member>;
  pending: boolean;
  onAddHunter(): void;
  onRun(routine: Routine): void;
};

/** Work the factory does in a project at regular intervals. */
export function RoutinesTable({ project, routines, members, pending, onAddHunter, onRun }: RoutinesTableProps) {
  const { t } = useTranslation("schedule");

  return (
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
                  <span className="text-small">{routine.lastRunAt ? formatTime(routine.lastRunAt) : t("never")}</span>
                )}
              </TableCell>
              <TableCell className={NEXT}>{routine.enabled ? formatTime(routine.nextRunAt) : "–"}</TableCell>
              <TableCell className={cn(CELL, "text-end")}>
                <Button
                  aria-label={t("runNowLabel", { label })}
                  className={RUN}
                  disabled={pending}
                  onClick={() => onRun(routine)}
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
  );
}
