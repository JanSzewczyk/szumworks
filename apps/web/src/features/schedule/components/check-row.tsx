import { Button, Select, SelectContent, SelectItem, Switch, TableCell, TableRow } from "@szum-tech/design-system";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import { CheckOutcome } from "@szumworks/shared/types/check";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { formatTime } from "../utils/labels";
import { CheckStateBadge } from "./check-state-badge";

type CheckRowProps = {
  check: Check;
  projectName: string;
  onConfigure(settings: CheckSettings): void;
  onRun(): void;
};

/** One check of a project, changed in place. */
export function CheckRow({ check, projectName, onConfigure, onRun }: CheckRowProps) {
  const { t } = useTranslation("schedule");
  const label = `${t(`checks.${check.kind}`)}, ${projectName}`;

  function configure(patch: Partial<CheckSettings>): void {
    const { enabled, intervalMinutes } = check;
    onConfigure({ enabled, intervalMinutes, ...patch });
  }

  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        {t(`checks.${check.kind}`)}
        {check.outcome === CheckOutcome.UNKNOWN ? (
          <div className="text-mute whitespace-normal">{check.message}</div>
        ) : null}
        {check.taskId ? (
          <Button asChild className="text-primary-text flex w-fit px-0" size="sm" variant="link">
            <Link search={{ task: check.taskId }} to="/tasks">
              {t("openTask")}
            </Link>
          </Button>
        ) : null}
      </TableCell>
      <TableCell>
        <Switch
          aria-label={t("enabledLabel", { label })}
          checked={check.enabled}
          onCheckedChange={(enabled) => configure({ enabled })}
        />
      </TableCell>
      <TableCell>
        <Select
          aria-label={t("frequencyLabel", { label })}
          className="w-40"
          onValueChange={(value) => configure({ intervalMinutes: Number(value) })}
          value={String(check.intervalMinutes)}
        >
          <SelectContent>
            {CHECK_INTERVALS.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {t(`intervals.${minutes}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <div>{formatTime(check.lastRunAt)}</div>
        <div className="text-mute">{check.enabled ? t("next", { time: formatTime(check.nextRunAt) }) : t("off")}</div>
      </TableCell>
      <TableCell>
        <CheckStateBadge check={check} />
      </TableCell>
      <TableCell>
        <Button
          aria-label={t("runNowLabel", { label })}
          disabled={check.running}
          onClick={onRun}
          size="icon-sm"
          title={t("runNow")}
          variant="outline"
        >
          <PlayIcon />
        </Button>
      </TableCell>
    </TableRow>
  );
}
