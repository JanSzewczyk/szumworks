import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldGroup,
  toast
} from "@szum-tech/design-system";
import { type Profile, ProfileSchema } from "@szumworks/shared";
import * as React from "react";

import { saveProfile } from "~/api/projects.ts";
import { TextAreaField } from "~/components/text-fields.tsx";

import { formatGate, formatTeam, parseGate, parseTeam } from "./profile-text.ts";

type ProfileFieldsProps = {
  profile: Profile;
};

function ProfileFields({ profile }: ProfileFieldsProps) {
  const [gate, setGate] = React.useState(() => formatGate(profile.gateScripts));
  const [team, setTeam] = React.useState(() => formatTeam(profile.team));
  const [saving, setSaving] = React.useState(false);

  async function save(): Promise<void> {
    const parsed = ProfileSchema.safeParse({ ...profile, gateScripts: parseGate(gate), team: parseTeam(team) });
    if (!parsed.success) {
      toast.error(`Popraw zespół: rola to np. developer, tester, reviewer albo qa, potem nazwa i podstawa.`);
      return;
    }
    setSaving(true);
    const [error] = await saveProfile(parsed.data);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success(`Zapisano profil ${profile.name}`);
  }

  return (
    <details className="rounded border border-border p-3">
      <summary className="cursor-pointer">{profile.name}</summary>
      <FieldGroup className="mt-4">
        <TextAreaField
          description="Skrypty do bramki, po jednym w linii. Zamienniki rozdziel znakiem |."
          label="Skrypty bramki"
          onValueChange={setGate}
          value={gate}
        />
        <TextAreaField
          description="Po jednej osobie w linii: rola | nazwa | podstawa."
          label="Domyślny zespół"
          onValueChange={setTeam}
          value={team}
        />
        <Button className="self-start" loading={saving} onClick={() => void save()} variant="outline">
          Zapisz profil
        </Button>
      </FieldGroup>
    </details>
  );
}

type ProfilesCardProps = {
  profiles: Array<Profile>;
};

export function ProfilesCard({ profiles }: ProfilesCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile technologii</CardTitle>
        <CardDescription>Z nich skan proponuje bramkę modułu. Zmiana działa przy następnym skanie.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {profiles.map((profile) => (
          <ProfileFields key={profile.id} profile={profile} />
        ))}
      </CardContent>
    </Card>
  );
}
