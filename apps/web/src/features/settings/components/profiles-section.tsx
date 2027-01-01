import { Button, FieldGroup, toast } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import { useMutation } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { FormTextAreaField } from "~/components/ui/form-fields";
import { saveProfile } from "~/features/projects/api/projects";

import { formatGate, formatTeam, type ProfileValues, profileResolver } from "../schemas/profile-text";
import { SettingsSection } from "./settings-section";

type ProfileFieldsProps = {
  profile: Profile;
};

function ProfileFields({ profile }: ProfileFieldsProps) {
  const { t } = useTranslation("settings");
  const { control, handleSubmit } = useForm<ProfileValues, unknown, Profile>({
    defaultValues: { gate: formatGate(profile.gateScripts), team: formatTeam(profile.team) },
    resolver: profileResolver(profile)
  });
  const save = useMutation({
    mutationFn: (input: Profile) => unwrap(saveProfile(input)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("profiles.saved", { name: profile.name }));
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
          <FormTextAreaField
            control={control}
            description={t("profiles.gateHint")}
            label={t("profiles.gate")}
            name="gate"
          />
          <FormTextAreaField
            control={control}
            description={t("profiles.teamHint")}
            label={t("profiles.team")}
            name="team"
          />
          <Button className="self-start" loading={save.isPending} type="submit" variant="outline">
            {t("profiles.save")}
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
  const { t } = useTranslation("settings");

  return (
    <SettingsSection hint={t("profiles.hint")} title={t("profiles.title")}>
      {profiles.map((profile) => (
        <ProfileFields key={profile.id} profile={profile} />
      ))}
    </SettingsSection>
  );
}
