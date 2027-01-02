import { zodResolver } from "@hookform/resolvers/zod";
import { Badge, Button, Label, Skeleton, Switch } from "@szum-tech/design-system";
import type { ContainerSettings, ContainerState } from "@szumworks/shared/schemas/container";
import { CircleCheckIcon, CircleXIcon } from "lucide-react";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FormNumberField, FormTextAreaField } from "~/components/ui/form-fields";
import { SaveError } from "~/components/ui/save-error";
import { Section } from "~/components/ui/section";

import { type ContainerFields, ContainerFormSchema, toContainerFields } from "../schemas/container-values";

type DockerStateProps = {
  docker: ContainerState["docker"];
};

function DockerState({ docker }: DockerStateProps) {
  const { t } = useTranslation("factory");

  return (
    <div className="flex flex-col items-start gap-3">
      <span className="text-body-sm font-medium">{t("container.docker")}</span>
      {docker.isReady ? (
        <Badge variant="success">
          <CircleCheckIcon aria-hidden="true" data-icon="inline-start" />
          {t("container.ready")}
        </Badge>
      ) : (
        <>
          <Badge variant="error">
            <CircleXIcon aria-hidden="true" data-icon="inline-start" />
            {t("container.notReady")}
          </Badge>
          <span className="text-small wrap-anywhere">{docker.reason}</span>
        </>
      )}
    </div>
  );
}

type ContainerFormProps = {
  state: ContainerState;
  /** Rejects when saving failed, and the form shows why. */
  onSave(settings: ContainerSettings): Promise<unknown>;
};

export function ContainerForm({ state, onSave }: ContainerFormProps) {
  const { t } = useTranslation(["factory", "common"]);
  const id = React.useId();
  const { control, formState, handleSubmit, setError } = useForm<ContainerFields, unknown, ContainerSettings>({
    defaultValues: toContainerFields(state.settings),
    resolver: zodResolver(ContainerFormSchema)
  });

  async function submit(typed: ContainerSettings): Promise<void> {
    try {
      await onSave(typed);
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <Section
      action={
        <Controller
          control={control}
          name="isEnabled"
          render={({ field }) => (
            <div className="flex items-center gap-3">
              <Label htmlFor={id}>{t("container.enabled")}</Label>
              <Switch checked={field.value} id={id} onCheckedChange={field.onChange} />
            </div>
          )}
        />
      }
      hint={t("container.hint")}
      title={t("container.title")}
    >
      <form className="flex max-w-3xl flex-col gap-4" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormNumberField control={control} label={t("container.from")} name="fromHour" />
          <FormNumberField control={control} label={t("container.to")} name="toHour" />
          <DockerState docker={state.docker} />
        </div>
        <FormTextAreaField
          control={control}
          description={t("container.hostsHint")}
          label={t("container.hosts")}
          name="hosts"
        />
        <SaveError messages={[formState.errors.root?.server?.message]} title={t("common:notSaved")} />
        <Button className="self-end" loading={formState.isSubmitting} type="submit" variant="outline">
          {t("container.save")}
        </Button>
      </form>
    </Section>
  );
}

/** Stands in for the form while Docker answers, or says why there is none. */
export function ContainerLoading({ error }: { error: Error | null }) {
  const { t } = useTranslation("factory");

  return (
    <Section title={t("container.title")}>
      {error ? (
        <SaveError messages={[error.message]} title={t("container.failed")} />
      ) : (
        <Skeleton className="h-48 max-w-3xl" />
      )}
    </Section>
  );
}
