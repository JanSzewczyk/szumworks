import { formatDateTime, type SystemStatus } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

import { SettingsSection } from "./settings-section.tsx";

type DataSectionProps = {
  status: SystemStatus;
};

export function DataSection({ status }: DataSectionProps) {
  const text = ui().settings.data;
  const rows = [
    { label: text.folder, value: status.dataDir },
    { label: text.database, value: status.databaseFile },
    { label: text.migrations, value: String(status.migrationsApplied) },
    {
      label: text.lastBackup,
      value: status.lastBackupAt ? formatDateTime(status.lastBackupAt, "medium") : text.none
    }
  ];

  return (
    <SettingsSection hint={text.hint} title={text.title}>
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
