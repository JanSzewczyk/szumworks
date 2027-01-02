import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Select,
  SelectContent,
  SelectItem,
  Switch
} from "@szum-tech/design-system";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import { ROUTINE_INTERVALS } from "@szumworks/shared/constants/routine";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { RoutineMember } from "./routine-member";

type SettingRowProps = {
  name: string;
  /** What tells the controls of this row from those of the others. */
  label: string;
  enabled: boolean;
  onEnabledChange(enabled: boolean): void;
  frequency: string;
  options: Array<{ value: string; label: string }>;
  onFrequencyChange(value: string): void;
  children?: React.ReactNode;
};

function SettingRow({
  name,
  label,
  enabled,
  onEnabledChange,
  frequency,
  options,
  onFrequencyChange,
  children
}: SettingRowProps) {
  const { t } = useTranslation("schedule");

  return (
    <li className="border-border grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-3 not-first:border-t sm:grid-cols-[auto_minmax(0,1fr)_11rem_12rem]">
      <Switch aria-label={t("enabledLabel", { label })} checked={enabled} onCheckedChange={onEnabledChange} />
      <span className="text-body-sm">{name}</span>
      <div className="col-start-2 sm:col-start-auto">
        <Select
          aria-label={t("frequencyLabel", { label })}
          className="w-44"
          disabled={!enabled}
          onValueChange={onFrequencyChange}
          value={frequency}
        >
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {children ? <div className="text-body-sm col-start-2 sm:col-start-auto">{children}</div> : null}
    </li>
  );
}

type SettingListProps = {
  title: string;
  children: React.ReactNode;
};

function SettingList({ title, children }: SettingListProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3 className="text-heading-h4" id={id}>
        {title}
      </h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

export type ScheduleDialogProps = {
  project: Pick<Project, "name">;
  checks: Array<Check>;
  routines: Array<Routine>;
  /** Of this project. */
  members: Array<Member>;
  pending: boolean;
  onAddHunter(): void;
  onConfigureCheck(check: Check, settings: CheckSettings): void;
  onConfigureRoutine(routine: Routine, settings: RoutineSettings): void;
};

/** Switches and frequencies of everything a project does regularly; each change is saved at once. */
export function ScheduleDialog({
  project,
  checks,
  routines,
  members,
  pending,
  onAddHunter,
  onConfigureCheck,
  onConfigureRoutine
}: ScheduleDialogProps) {
  const { t } = useTranslation("schedule");

  function configureCheck(check: Check, patch: Partial<CheckSettings>): void {
    const { enabled, intervalMinutes } = check;
    onConfigureCheck(check, { enabled, intervalMinutes, ...patch });
  }

  function configureRoutine(routine: Routine, patch: Partial<RoutineSettings>): void {
    const { enabled, intervalDays, memberId } = routine;
    onConfigureRoutine(routine, { enabled, intervalDays, memberId, ...patch });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{t("dialog.open")}</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} width="3xl">
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{t("dialog.title", { name: project.name })}</DialogTitle>
        </DialogHeader>
        <div className="-mx-4 flex max-h-[60vh] flex-col gap-6 overflow-y-auto px-4">
          <SettingList title={t("dialog.checks")}>
            {checks.map((check) => (
              <SettingRow
                enabled={check.enabled}
                frequency={String(check.intervalMinutes)}
                key={check.kind}
                label={`${t(`checks.${check.kind}`)}, ${project.name}`}
                name={t(`checks.${check.kind}`)}
                onEnabledChange={(enabled) => configureCheck(check, { enabled })}
                onFrequencyChange={(value) => configureCheck(check, { intervalMinutes: Number(value) })}
                options={CHECK_INTERVALS.map((minutes) => ({
                  label: t(`intervals.${minutes}`),
                  value: String(minutes)
                }))}
              />
            ))}
          </SettingList>
          <SettingList title={t("routinesTitle")}>
            {routines.map((routine) => {
              const label = `${t(`routines.${routine.kind}.title`)}, ${project.name}`;
              return (
                <SettingRow
                  enabled={routine.enabled}
                  frequency={String(routine.intervalDays)}
                  key={routine.kind}
                  label={label}
                  name={t(`routines.${routine.kind}.title`)}
                  onEnabledChange={(enabled) => configureRoutine(routine, { enabled })}
                  onFrequencyChange={(value) => configureRoutine(routine, { intervalDays: Number(value) })}
                  options={ROUTINE_INTERVALS.map((days) => ({ label: t(`days.${days}`), value: String(days) }))}
                >
                  <RoutineMember
                    disabled={!routine.enabled}
                    label={label}
                    members={members}
                    onAddHunter={onAddHunter}
                    onChange={(memberId) => configureRoutine(routine, { memberId })}
                    pending={pending}
                    routine={routine}
                  />
                </SettingRow>
              );
            })}
          </SettingList>
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <p className="text-mute">{t("dialog.saved")}</p>
          <DialogClose asChild>
            <Button>{t("dialog.done")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
