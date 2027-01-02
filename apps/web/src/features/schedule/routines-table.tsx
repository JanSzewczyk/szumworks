import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/project";
import { ROUTINE_INTERVALS, ROUTINE_ROLES, type Routine, type RoutineSettings } from "@szumworks/shared/routine";
import type { Member } from "@szumworks/shared/team";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatTime } from "./labels";

/** A select cannot hold an empty value. */
const AUTOMATIC = "auto";

type MemberCellProps = {
  routine: Routine;
  members: Array<Member>;
  label: string;
  onChange(memberId: string | null): void;
};

/** Who does it: a member whose role fits, or Szumworks itself. */
function MemberCell({ routine, members, label, onChange }: MemberCellProps) {
  const { t } = useTranslation("schedule");
  const roles = ROUTINE_ROLES[routine.kind];
  if (roles.length === 0) return <span className="text-mute">{t("noModel")}</span>;

  const fitting = members.filter((member) => member.enabled && roles.includes(member.settings.role));
  if (fitting.length === 0) {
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
      value={fitting.some((member) => member.id === routine.memberId) ? (routine.memberId ?? AUTOMATIC) : AUTOMATIC}
    >
      <SelectContent>
        <SelectItem value={AUTOMATIC}>{t("byRole")}</SelectItem>
        {fitting.map((member) => (
          <SelectItem key={member.id} value={member.id}>
            {member.settings.name}
          </SelectItem>
        ))}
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
  onConfigure(routine: Routine, settings: RoutineSettings): void;
  onRun(routine: Routine): void;
};

/** Work the factory does in a project at regular intervals. */
export function RoutinesTable({ project, routines, members, pending, onConfigure, onRun }: RoutinesTableProps) {
  const { t } = useTranslation(["schedule", "common"]);

  function configure(routine: Routine, patch: Partial<RoutineSettings>): void {
    const { enabled, intervalDays, memberId } = routine;
    onConfigure(routine, { enabled, intervalDays, memberId, ...patch });
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("routine")}</TableHead>
          <TableHead>{t("enabled")}</TableHead>
          <TableHead>{t("frequency")}</TableHead>
          <TableHead>{t("member")}</TableHead>
          <TableHead>{t("lastRun")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("common:actions")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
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
