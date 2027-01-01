import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Switch, toast } from "@szum-tech/design-system";
import type { ContainerSettings, ContainerState } from "@szumworks/shared/schemas/container";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { FieldRow } from "~/components/ui/field-row";
import { FormNumberField, FormTextAreaField } from "~/components/ui/form-fields";
import { saveContainer } from "~/features/autonomy/api/autonomy";

import { type ContainerFields, ContainerFormSchema, toContainerFields } from "../schemas/container-values";
import { SettingsLoading } from "./settings-loading";
import { SettingsSection } from "./settings-section";

type ContainerSettingsViewProps = {
  state: ContainerState;
  pending: boolean;
  onSave(settings: ContainerSettings): void;
};

export function ContainerSettingsView({ state, pending, onSave }: ContainerSettingsViewProps) {
  const { t } = useTranslation("settings");
  const id = React.useId();
  const { control, handleSubmit } = useForm<ContainerFields, unknown, ContainerSettings>({
    defaultValues: toContainerFields(state.settings),
    resolver: zodResolver(ContainerFormSchema)
  });

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(onSave)(event)}>
      <SettingsSection hint={t("container.hint")} title={t("container.title")}>
        <div className="flex flex-wrap justify-between gap-x-8 gap-y-1 py-4">
          <span className="font-medium">{t("container.docker")}</span>
          <span className="text-muted-foreground wrap-anywhere">
            {state.docker.isReady ? t("container.ready") : t("container.notReady", { reason: state.docker.reason })}
          </span>
        </div>
        <Controller
          control={control}
          name="isEnabled"
          render={({ field }) => (
            <FieldRow controlId={id} label={t("container.enabled")}>
              <Switch checked={field.value} id={id} onCheckedChange={field.onChange} />
            </FieldRow>
          )}
        />
        <FormNumberField control={control} label={t("container.from")} name="fromHour" row />
        <FormNumberField
          control={control}
          description={t("container.toHint")}
          label={t("container.to")}
          name="toHour"
          row
        />
        <div className="py-4">
          <FormTextAreaField
            control={control}
            description={t("container.hostsHint")}
            label={t("container.hosts")}
            name="hosts"
          />
        </div>
        <div className="flex justify-end py-4">
          <Button loading={pending} type="submit" variant="outline">
            {t("container.save")}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}

export function ContainerSection() {
  const { t } = useTranslation("settings");
  const { data, error } = useQuery({ ...queries.container(), refetchOnMount: "always" });
  const save = useMutation({
    mutationFn: (settings: ContainerSettings) => unwrap(saveContainer(settings)),
    onError: (refused) => toast.error(refused.message),
    onSuccess(saved) {
      toast.success(t("container.saved"));
      queryClient.setQueryData(queries.container().queryKey, saved);
    }
  });

  return data ? (
    <ContainerSettingsView onSave={(settings) => save.mutate(settings)} pending={save.isPending} state={data} />
  ) : (
    <SettingsLoading error={error} failed={t("container.failed")} title={t("container.title")} />
  );
}
