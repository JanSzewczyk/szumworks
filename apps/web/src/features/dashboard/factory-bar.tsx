import { Button, Item, ItemActions, ItemContent, ItemDescription, ItemTitle, Switch } from "@szum-tech/design-system";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatUsd } from "~/components/format";

type FactoryBarProps = {
  factory: FactoryState;
  pending: boolean;
  onSwitch(enabled: boolean): void;
};

/** The switch of the whole factory, with what it does and what the day has cost. */
export function FactoryBar({ factory, pending, onSwitch }: FactoryBarProps) {
  const { t } = useTranslation("dashboard");
  const id = React.useId();
  const { enabled, limits, spentTodayUsd } = factory;
  const cost = formatUsd(spentTodayUsd);

  return (
    <Item variant="outline">
      <ItemContent className="min-w-64">
        <ItemTitle>
          <label htmlFor={id}>{t("factory.title")}</label>
        </ItemTitle>
        <ItemDescription className="line-clamp-none">{enabled ? t("factory.on") : t("factory.off")}</ItemDescription>
      </ItemContent>
      <ItemActions className="justify-between gap-6 max-sm:w-full">
        <div className="flex flex-col items-start">
          <span className="text-body-sm">
            {limits.dailyBudgetUsd === null
              ? t("factory.cost", { cost })
              : t("factory.costOfBudget", { budget: formatUsd(limits.dailyBudgetUsd), cost })}
          </span>
          <Button asChild className="text-primary-text h-auto px-0" size="sm" variant="link">
            <Link search={{ group: "factory" }} to="/settings">
              {limits.dailyBudgetUsd === null ? t("factory.setBudget") : t("factory.limits")}
            </Link>
          </Button>
        </div>
        <Switch checked={enabled} disabled={pending} id={id} onCheckedChange={onSwitch} />
      </ItemActions>
    </Item>
  );
}
