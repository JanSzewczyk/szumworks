import { Switch } from "@szum-tech/design-system";
import { HardHatIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { BuiltInHeader } from "~/components/ui/built-in-header";

type ForemanHeaderProps = {
  enabled: boolean;
  pending: boolean;
  onSwitch(enabled: boolean): void;
};

/** The only place where the factory is switched. */
export function ForemanHeader({ enabled, pending, onSwitch }: ForemanHeaderProps) {
  const { t } = useTranslation("factory");

  return (
    <BuiltInHeader hint={t("foreman.hint")} icon={HardHatIcon} title={t("foreman.title")}>
      <div className="flex items-center gap-2">
        <span className="text-body-sm font-medium">{enabled ? t("foreman.on") : t("foreman.off")}</span>
        <Switch aria-label={t("foreman.factory")} checked={enabled} disabled={pending} onCheckedChange={onSwitch} />
      </div>
    </BuiltInHeader>
  );
}
