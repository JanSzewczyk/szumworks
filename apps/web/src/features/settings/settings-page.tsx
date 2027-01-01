import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@szum-tech/design-system";
import { type AgentCatalog, formatDateTime, type Limits, type Profile, type SystemStatus } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

import { LanguageCard } from "./language-card.tsx";
import { LimitsCard } from "./limits-card.tsx";
import { ProfilesCard } from "./profiles-card.tsx";
import { SourcesCard } from "./sources-card.tsx";

type SettingsPageProps = {
  status: SystemStatus;
  profiles: Array<Profile>;
  limits: Limits;
  catalog: AgentCatalog;
};

export function SettingsPage({ status, profiles, limits, catalog }: SettingsPageProps) {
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
    <>
      <h1 className="text-heading-h1">{ui().settings.title}</h1>
      <LanguageCard />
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
      <ProfilesCard profiles={profiles} />
      <LimitsCard limits={limits} />
      <SourcesCard catalog={catalog} />
    </>
  );
}
