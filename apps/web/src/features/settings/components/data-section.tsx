import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { SystemStatus } from "@szumworks/shared/schemas/system-status";
import { useTranslation } from "react-i18next";

import { APP_VERSION } from "~/lib/version";
import { SettingsSection } from "./settings-section";

type DataSectionProps = {
  status: SystemStatus;
};

export function DataSection({ status }: DataSectionProps) {
  const { t } = useTranslation("settings");
  const rows = [
    { label: t("data.version"), value: APP_VERSION },
    { label: t("data.folder"), value: status.dataDir },
    { label: t("data.database"), value: status.databaseFile },
    { label: t("data.migrations"), value: String(status.migrationsApplied) },
    {
      label: t("data.lastBackup"),
      value: status.lastBackupAt ? formatDateTime(status.lastBackupAt, "medium") : t("data.none")
    }
  ];

  return (
    <SettingsSection hint={t("data.hint")} title={t("data.title")}>
      <dl className="divide-border divide-y">
        {rows.map((row) => (
          <div className="flex flex-wrap justify-between gap-x-8 gap-y-1 py-4" key={row.label}>
            <dt className="font-medium">{row.label}</dt>
            <dd className="text-muted-foreground break-all">{row.value}</dd>
          </div>
        ))}
      </dl>
    </SettingsSection>
  );
}
