import { Avatar, AvatarFallback, Switch } from "@szum-tech/design-system";
import { HardHatIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

type ForemanHeaderProps = {
  enabled: boolean;
  pending: boolean;
  onSwitch(enabled: boolean): void;
};

/** The only place where the factory is switched. */
export function ForemanHeader({ enabled, pending, onSwitch }: ForemanHeaderProps) {
  const { t } = useTranslation("factory");

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar aria-hidden="true" className="size-12">
          <AvatarFallback className="bg-primary text-primary-foreground">
            <HardHatIcon className="size-6" />
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-heading-h1">{t("foreman.title")}</h1>
          <p className="text-mute">{t("foreman.hint")}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-body-sm font-medium">{enabled ? t("foreman.on") : t("foreman.off")}</span>
        <Switch aria-label={t("foreman.factory")} checked={enabled} disabled={pending} onCheckedChange={onSwitch} />
      </div>
    </div>
  );
}
