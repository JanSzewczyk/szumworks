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
import { ROUTINE_INTERVALS, ROUTINE_ROLES } from "@szumworks/shared/constants/routine";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatTime } from "../utils/labels";
import { ScheduleHeader } from "./schedule-header";

/** A select cannot hold an empty value. */
const AUTOMATIC = "auto";

type MemberCellProps = {
  routine: Routine;
  members: Array<Member>;
  label: string;
  onAddHunter(): void;
  onChange(memberId: string | null): void;
};

/** Who does it: a member whose role fits, or Szumworks itself. */
function MemberCell({ routine, members, label, onAddHunter, onChange }: MemberCellProps) {
  const { t } = useTranslation("schedule");
  const roles = new Set(ROUTINE_ROLES[routine.kind]);
  if (roles.size === 0) return <span className="text-mute">{t("noModel")}</span>;

  const fitting = members.filter((member) => member.enabled && roles.has(member.settings.role));
  /** Whoever was chosen stays on the list, or the reason for a refusal would not be seen and could not be changed. */
  const assigned =
    routine.memberId === null || fitting.some((member) => member.id === routine.memberId) ? null : routine.memberId;
  const assignedName = members.find((member) => member.id === assigned)?.settings.name;
  if (fitting.length === 0 && assigned === null && routine.kind === RoutineKind.DISCOVERY) {
    return (
      <Button onClick={onAddHunter} size="sm" variant="outline">
        {t("addHunter")}
      </Button>
    );
  }
  if (fitting.length === 0 && assigned === null) {
    return (
      <Button asChild className="text-primary-text px-0" size="sm" variant="link">
        <Link params={{ projectId: routine.projectId }} to="/team/$projectId">
          {t("addMember")}
        </Link>
      </Button>
    );
  }
  return (
    <Select
      aria-label={t("memberLabel", { label })}
      className="w-48"
      onValueChange={(value) => onChange(value === AUTOMATIC ? null : value)}
      value={routine.memberId ?? AUTOMATIC}
    >
      <SelectContent>
        <SelectItem value={AUTOMATIC}>{t("byRole")}</SelectItem>
        {fitting.map((member) => (
          <SelectItem key={member.id} value={member.id}>
            {member.settings.name}
          </SelectItem>
        ))}
        {assigned === null ? null : (
          <SelectItem value={assigned}>
            {assignedName ? t("memberUnfit", { name: assignedName }) : t("memberGone")}
          </SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}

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
                <MemberCell
                  label={label}
                  members={members}
                  onAddHunter={onAddHunter}
                  onChange={(memberId) => configure(routine, { memberId })}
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
