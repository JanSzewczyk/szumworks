import { Button, FieldGroup, toast } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { saveProfile } from "~/api/projects.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { FormTextAreaField } from "~/components/form-fields.tsx";
import { ui } from "~/i18n/index.ts";

import { formatGate, formatTeam, type ProfileValues, profileResolver } from "./profile-text.ts";
import { SettingsSection } from "./settings-section.tsx";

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
    <details className="group/profile py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
        {profile.name}
        <ChevronDownIcon className="text-muted-foreground size-4 transition-transform group-open/profile:rotate-180" />
      </summary>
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

type ProfilesSectionProps = {
  profiles: Array<Profile>;
};

export function ProfilesSection({ profiles }: ProfilesSectionProps) {
  const text = ui().settings.profiles;

  return (
    <SettingsSection hint={text.hint} title={text.title}>
      {profiles.map((profile) => (
        <ProfileFields key={profile.id} profile={profile} />
      ))}
    </SettingsSection>
  );
}
