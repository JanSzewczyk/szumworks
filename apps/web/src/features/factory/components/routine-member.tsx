import { Button, Select, SelectContent, SelectItem } from "@szum-tech/design-system";
import { ROUTINE_ROLES } from "@szumworks/shared/constants/routine";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

/** A select cannot hold an empty value. */
const AUTOMATIC = "auto";

type RoutineMemberProps = {
  routine: Routine;
  /** Of the routine's project. */
  members: Array<Member>;
  label: string;
  /** A change is being saved or a run started. */
  pending: boolean;
  disabled?: boolean;
  onAddHunter(): void;
  /** Without it the choice is only shown. */
  onChange?(memberId: string | null): void;
};

/** Who does a routine: a member whose role fits, or Szumworks itself. */
export function RoutineMember({
  routine,
  members,
  label,
  pending,
  disabled = false,
  onAddHunter,
  onChange
}: RoutineMemberProps) {
  const { t } = useTranslation("schedule");
  const roles = new Set(ROUTINE_ROLES[routine.kind]);
  if (roles.size === 0) {
    return onChange ? (
      <Select aria-label={t("memberLabel", { label })} className="w-full" disabled value={AUTOMATIC}>
        <SelectContent>
          <SelectItem value={AUTOMATIC}>{t("noAgent")}</SelectItem>
        </SelectContent>
      </Select>
    ) : (
      <span className="text-mute">{t("noModel")}</span>
    );
  }

  const fitting = members.filter((member) => member.enabled && roles.has(member.settings.role));
  /** Whoever was chosen stays on the list, or the reason for a refusal would not be seen and could not be changed. */
  const assigned =
    routine.memberId === null || fitting.some((member) => member.id === routine.memberId) ? null : routine.memberId;
  const assignedName = members.find((member) => member.id === assigned)?.settings.name;
  const unfit = assignedName ? t("memberUnfit", { name: assignedName }) : t("memberGone");

  if (fitting.length === 0 && assigned === null && routine.kind === RoutineKind.DISCOVERY) {
    return (
      <Button
        /** Wider than half of a phone's row. */
        className="justify-self-start max-sm:col-span-2"
        disabled={pending}
        onClick={onAddHunter}
        size="sm"
        type="button"
        variant="outline"
      >
        {t("addHunter")}
      </Button>
    );
  }
  if (fitting.length === 0 && assigned === null) {
    return (
      <Button asChild className="text-primary-text justify-self-start px-0" size="sm" variant="link">
        <Link params={{ projectId: routine.projectId }} to="/projects/$projectId/team">
          {t("addMember")}
        </Link>
      </Button>
    );
  }
  if (!onChange) {
    const chosen = fitting.find((member) => member.id === routine.memberId)?.settings.name ?? t("byRole");
    const shown = assigned === null ? chosen : unfit;
    return <span>{shown}</span>;
  }
  return (
    <Select
      aria-label={t("memberLabel", { label })}
      className="w-full"
      /** Whoever cannot do it any more has to be replaced before anything else here can be saved. */
      disabled={disabled && assigned === null}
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
        {assigned === null ? null : <SelectItem value={assigned}>{unfit}</SelectItem>}
      </SelectContent>
    </Select>
  );
}
