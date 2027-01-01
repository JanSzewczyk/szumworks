import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@szum-tech/design-system";
import type { Profile, SystemStatus } from "@szumworks/shared";
import { ProfilesCard } from "./profiles-card.tsx";

const dateTime = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });

type SettingsPageProps = {
  status: SystemStatus;
  profiles: Array<Profile>;
};

export function SettingsPage({ status, profiles }: SettingsPageProps) {
  const rows = [
    { label: "Folder z danymi", value: status.dataDir },
    { label: "Baza", value: status.databaseFile },
    { label: "Zastosowane migracje", value: String(status.migrationsApplied) },
    { label: "Ostatnia kopia", value: status.lastBackupAt ? dateTime.format(new Date(status.lastBackupAt)) : "brak" }
  ];

  return (
    <>
      <h1 className="text-heading-h1">Ustawienia</h1>
      <Card>
        <CardHeader>
          <CardTitle>Dane i kopie</CardTitle>
          <CardDescription>Kopia bazy powstaje raz dziennie, przechowywanych jest 14 ostatnich.</CardDescription>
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
    </>
  );
}
