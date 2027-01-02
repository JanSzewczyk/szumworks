import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { formatUsd } from "~/utils/format";

type FactoryBarProps = {
  factory: FactoryState;
};

/** Whether the factory works, with what it does and what the day has cost. The foreman's page switches it. */
export function FactoryBar({ factory }: FactoryBarProps) {
  const { t } = useTranslation("dashboard");
  const { enabled, limits, spentTodayUsd } = factory;
  const cost = formatUsd(spentTodayUsd);

  return (
    <Item variant="outline">
      <ItemContent className="min-w-64">
        <ItemTitle>{enabled ? t("factory.on") : t("factory.off")}</ItemTitle>
        <ItemDescription className="line-clamp-none">
          {enabled ? t("factory.onHint") : t("factory.offHint")}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="justify-between gap-6 max-sm:w-full">
        <span className="text-body-sm">
          {limits.dailyBudgetUsd === null
            ? t("factory.cost", { cost })
            : t("factory.costOfBudget", { budget: formatUsd(limits.dailyBudgetUsd), cost })}
        </span>
        <Button asChild size="sm" variant="outline">
          <Link to="/team/foreman">{t("factory.link")}</Link>
        </Button>
      </ItemActions>
    </Item>
  );
}
