import { Button, toast } from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Limits, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { SaveError } from "~/components/ui/save-error";
import { createTemplate, removeTemplate, updateTemplate } from "../api/team";

import { SettingsFields } from "../components/settings-fields";
import { type TemplateValues, templateResolver } from "../schemas/template-resolver";

type TemplatePageProps = {
  /** `null` while a new one is being written. */
  template: Template | null;
  catalog: AgentCatalog;
  limits: Limits;
};

export function TemplatePage({ template, catalog, limits }: TemplatePageProps) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const { control, handleSubmit, setError } = useForm<TemplateValues, unknown, TemplateInput>({
    defaultValues: { settings: template?.settings ?? { role: "developer" } },
    resolver: templateResolver
  });
  const { errors, isSubmitting } = useFormState({ control });

  const save = useMutation({
    mutationFn: (input: TemplateInput) => unwrap(template ? updateTemplate(template.id, input) : createTemplate(input)),
    onSuccess() {
      toast.success(t("templateSaved"));
      void queryClient.invalidateQueries({ queryKey: queries.templates().queryKey, refetchType: "none" });
      return navigate({ to: "/team" });
    }
  });

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(removeTemplate(id)),
    onError: (error) => setError("root.server", { message: error.message }),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: queries.templates().queryKey, refetchType: "none" });
      return navigate({ to: "/team" });
    }
  });

  async function submit(settings: TemplateInput): Promise<void> {
    try {
      await save.mutateAsync(settings);
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <>
      <h1 className="text-heading-h1">
        {template ? t("templateTitle", { name: template.settings.name }) : t("newTemplate")}
      </h1>
      {template && template.usedIn.length > 0 ? (
        <p className="text-mute">{t("templateChange", { projects: [...new Set(template.usedIn)].join(", ") })}</p>
      ) : null}
      <form className="flex flex-col gap-6" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
        <Controller
          control={control}
          name="settings"
          render={({ field }) => (
            <SettingsFields
              catalog={catalogFor(catalog, null)}
              inherited={resolveMember(limits, null, {})}
              onChange={field.onChange}
              overrides={field.value}
            />
          )}
        />
        <SaveError messages={[errors.settings?.message, errors.root?.server?.message]} title={t("common:failed")} />
        <Button className="self-start" loading={isSubmitting} type="submit">
          {t("saveTemplate")}
        </Button>
      </form>
      {template && template.usedIn.length === 0 ? (
        <ConfirmButton
          description={t("templateUnused")}
          label={t("removeTemplate")}
          onConfirm={() => remove.mutate(template.id)}
          title={t("removeTemplateTitle", { name: template.settings.name })}
        />
      ) : null}
    </>
  );
}
