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
import { ui } from "~/i18n/index.ts";

import { formatGate, formatTeam, parseGate, parseTeam } from "./profile-text.ts";

type ProfileFieldsProps = {
  profile: Profile;
};

function ProfileFields({ profile }: ProfileFieldsProps) {
  const [gate, setGate] = React.useState(() => formatGate(profile.gateScripts));
  const [team, setTeam] = React.useState(() => formatTeam(profile.team));
  const [saving, setSaving] = React.useState(false);
  const text = ui().settings.profiles;

  async function save(): Promise<void> {
    const parsed = ProfileSchema.safeParse({ ...profile, gateScripts: parseGate(gate), team: parseTeam(team) });
    if (!parsed.success) {
      toast.error(text.invalidTeam);
      return;
    }
    setSaving(true);
    const [error] = await saveProfile(parsed.data);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success(text.saved(profile.name));
  }

  return (
    <details className="border-border rounded border p-3">
      <summary className="cursor-pointer">{profile.name}</summary>
      <FieldGroup className="mt-4">
        <TextAreaField description={text.gateHint} label={text.gate} onValueChange={setGate} value={gate} />
        <TextAreaField description={text.teamHint} label={text.team} onValueChange={setTeam} value={team} />
        <Button className="self-start" loading={saving} onClick={() => void save()} variant="outline">
          {text.save}
        </Button>
      </FieldGroup>
    </details>
  );
}

type ProfilesCardProps = {
  profiles: Array<Profile>;
};

export function ProfilesCard({ profiles }: ProfilesCardProps) {
  const text = ui().settings.profiles;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {profiles.map((profile) => (
          <ProfileFields key={profile.id} profile={profile} />
        ))}
      </CardContent>
    </Card>
  );
}
