import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableRow
} from "@szum-tech/design-system";
import { ROUTINE_INTERVALS } from "@szumworks/shared/constants/routine";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatTime } from "../utils/labels";
import { RoutineMember } from "./routine-member";
import { ScheduleHeader } from "./schedule-header";

type RoutinesTableProps = {
  project: Pick<Project, "name">;
  routines: Array<Routine>;
  /** Of this project. */
  members: Array<Member>;
  pending: boolean;
  onAddHunter(): void;
  onConfigure(routine: Routine, settings: RoutineSettings): void;
  onRun(routine: Routine): void;
};

/** Work the factory does in a project at regular intervals. */
export function RoutinesTable({
  project,
  routines,
  members,
  pending,
  onAddHunter,
  onConfigure,
  onRun
}: RoutinesTableProps) {
  const { t } = useTranslation("schedule");

  function configure(routine: Routine, patch: Partial<RoutineSettings>): void {
    const { enabled, intervalDays, memberId } = routine;
    onConfigure(routine, { enabled, intervalDays, memberId, ...patch });
  }

  return (
    <Table>
      <ScheduleHeader columns={[t("routine"), t("enabled"), t("frequency"), t("member"), t("lastRun")]} />
      <TableBody>
        {routines.map((routine) => {
          const label = `${t(`routines.${routine.kind}.title`)}, ${project.name}`;
          return (
            <TableRow key={routine.kind}>
              <TableCell className="min-w-56 whitespace-normal">
                {t(`routines.${routine.kind}.title`)}
                <div className="text-mute">{t(`routines.${routine.kind}.result`)}</div>
                {routine.message ? <div className="text-body-sm wrap-anywhere">{routine.message}</div> : null}
              </TableCell>
              <TableCell>
                <Switch
                  aria-label={t("enabledLabel", { label })}
                  checked={routine.enabled}
                  disabled={pending}
                  onCheckedChange={(enabled) => configure(routine, { enabled })}
                />
              </TableCell>
              <TableCell>
                <Select
                  aria-label={t("frequencyLabel", { label })}
                  className="w-40"
                  onValueChange={(value) => configure(routine, { intervalDays: Number(value) })}
                  value={String(routine.intervalDays)}
                >
                  <SelectContent>
                    {ROUTINE_INTERVALS.map((days) => (
                      <SelectItem key={days} value={String(days)}>
                        {t(`days.${days}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>
                <RoutineMember
                  label={label}
                  members={members}
                  onAddHunter={onAddHunter}
                  onChange={(memberId) => configure(routine, { memberId })}
                  pending={pending}
                  routine={routine}
                />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {routine.runId ? (
                  <Link className="text-primary-text" params={{ runId: routine.runId }} to="/runs/$runId">
                    {formatTime(routine.lastRunAt)}
                  </Link>
                ) : (
                  formatTime(routine.lastRunAt)
                )}
                <div className="text-mute">
                  {routine.enabled ? t("next", { time: formatTime(routine.nextRunAt) }) : t("off")}
                </div>
              </TableCell>
              <TableCell>
                <Button
                  aria-label={t("runNowLabel", { label })}
                  disabled={pending}
                  onClick={() => onRun(routine)}
                  size="icon-sm"
                  title={t("runNow")}
                  variant="outline"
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
