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
import type { Profile } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { saveProfile } from "~/api/projects.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { FormTextAreaField } from "~/components/form-fields.tsx";
import { ui } from "~/i18n/index.ts";

import { formatGate, formatTeam, type ProfileValues, profileResolver } from "./profile-text.ts";

type ProfileFieldsProps = {
  profile: Profile;
};

function ProfileFields({ profile }: ProfileFieldsProps) {
  const { control, handleSubmit } = useForm<ProfileValues, unknown, Profile>({
    defaultValues: { gate: formatGate(profile.gateScripts), team: formatTeam(profile.team) },
    resolver: profileResolver(profile)
  });
  const text = ui().settings.profiles;
  const save = useMutation({
    mutationFn: (input: Profile) => unwrap(saveProfile(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(text.saved(profile.name));
      return queryClient.invalidateQueries({ queryKey: queries.profiles().queryKey });
    }
  });

  return (
    <details className="border-border rounded border p-3">
      <summary className="cursor-pointer">{profile.name}</summary>
      <form noValidate onSubmit={(event) => void handleSubmit((input) => save.mutate(input))(event)}>
        <FieldGroup className="mt-4">
          <FormTextAreaField control={control} description={text.gateHint} label={text.gate} name="gate" />
          <FormTextAreaField control={control} description={text.teamHint} label={text.team} name="team" />
          <Button className="self-start" loading={save.isPending} type="submit" variant="outline">
            {text.save}
          </Button>
        </FieldGroup>
      </form>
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
