import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@szum-tech/design-system";
import { formatDateTime, type SystemStatus } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

type DataCardProps = {
  status: SystemStatus;
};

export function DataCard({ status }: DataCardProps) {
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
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-2">
          {rows.map((row) => (
            <div className="flex flex-wrap justify-between gap-2" key={row.label}>
              <dt className="text-mute">{row.label}</dt>
              <dd className="text-body-sm break-all">{row.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
