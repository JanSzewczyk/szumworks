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
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { useTranslation } from "react-i18next";

type SettingRowProps = {
  name: string;
  /** What tells the controls of this row from those of the others. */
  label: string;
  enabled: boolean;
  onEnabledChange(enabled: boolean): void;
  frequency: string;
  options: Array<{ value: string; label: string }>;
  onFrequencyChange(value: string): void;
};

function SettingRow({ name, label, enabled, onEnabledChange, frequency, options, onFrequencyChange }: SettingRowProps) {
  const { t } = useTranslation("schedule");

  return (
    <li className="border-border grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-3 not-first:border-t sm:grid-cols-[auto_minmax(0,1fr)_11rem]">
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
    </li>
  );
}

export type ScheduleDialogProps = {
  project: Pick<Project, "name">;
  checks: Array<Check>;
  onConfigureCheck(check: Check, settings: CheckSettings): void;
};

/** Switches and frequencies of the checks of a project; each change is saved at once. */
export function ScheduleDialog({ project, checks, onConfigureCheck }: ScheduleDialogProps) {
  const { t } = useTranslation("schedule");

  function configureCheck(check: Check, patch: Partial<CheckSettings>): void {
    const { enabled, intervalMinutes } = check;
    onConfigureCheck(check, { enabled, intervalMinutes, ...patch });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button aria-label={t("dialog.open", { name: project.name })} size="sm" variant="outline">
          {t("change")}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} width="2xl">
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{t("dialog.title", { name: project.name })}</DialogTitle>
        </DialogHeader>
        <ul className="-mx-4 flex max-h-[60vh] flex-col overflow-y-auto px-4">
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
        </ul>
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
