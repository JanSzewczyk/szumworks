import { Progress } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Stat, Stats } from "~/components/ui/stats";
import { QueueLink } from "~/features/work";
import { formatUsd } from "~/utils/format";

type PartProps = {
  label: string;
  /** What the numbers above the bar say, read out in place of a percentage. */
  text: string;
  part: number;
  whole: number;
};

/** Runs started before a limit was lowered, and those that go past the budget, still fit in the bar. */
function Part({ label, text, part, whole }: PartProps) {
  return (
    <Progress aria-label={label} getValueLabel={() => text} value={Math.min(100, Math.round((part / whole) * 100))} />
  );
}

type ForemanStatsProps = {
  factory: Pick<FactoryState, "activeRunIds" | "limits" | "spentTodayUsd">;
  queued: number;
  onHold: number;
};

export function ForemanStats({ factory, queued, onHold }: ForemanStatsProps) {
  const { t } = useTranslation("factory");
  const { activeRunIds, limits, spentTodayUsd } = factory;
  const { dailyBudgetUsd, maxRuns } = limits;
  const places = t("foreman.placesOf", { taken: activeRunIds.length, total: maxRuns });
  const spent = formatUsd(spentTodayUsd);
  const cost =
    dailyBudgetUsd === null ? spent : t("foreman.costOfBudget", { budget: formatUsd(dailyBudgetUsd), cost: spent });

  return (
    <Stats>
      <Stat label={t("foreman.places")} value={places}>
        <Part label={t("foreman.places")} part={activeRunIds.length} text={places} whole={maxRuns} />
      </Stat>
      <Stat label={t("foreman.cost")} value={cost}>
        {dailyBudgetUsd === null ? null : (
          <Part label={t("foreman.cost")} part={spentTodayUsd} text={cost} whole={dailyBudgetUsd} />
        )}
        <Link
          className="text-body-sm text-primary-text self-start hover:underline"
          search={{ tab: "config" }}
          to="/team/foreman"
        >
          {dailyBudgetUsd === null ? t("foreman.setBudget") : t("foreman.changeLimits")}
        </Link>
      </Stat>
      <Stat label={t("foreman.queued")} value={queued}>
        <QueueLink />
      </Stat>
      <Stat label={t("foreman.onHold")} value={onHold} />
    </Stats>
  );
}
