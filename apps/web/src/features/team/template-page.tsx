import { Button, toast } from "@szum-tech/design-system";
import {
  type AgentCatalog,
  catalogFor,
  type Limits,
  resolveMember,
  type Template,
  type TemplateInput
} from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm, useFormState } from "react-hook-form";

import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { createTemplate, removeTemplate, updateTemplate } from "~/api/team.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";
import { SaveError } from "~/components/save-error.tsx";
import { ui } from "~/i18n/index.ts";

import { SettingsFields } from "./settings-fields.tsx";
import { type TemplateValues, templateResolver } from "./template-resolver.ts";

type TemplatePageProps = {
  /** `null` while a new one is being written. */
  template: Template | null;
  catalog: AgentCatalog;
  limits: Limits;
};

export function TemplatePage({ template, catalog, limits }: TemplatePageProps) {
  const navigate = useNavigate();
  const { control, handleSubmit, setError } = useForm<TemplateValues, unknown, TemplateInput>({
    defaultValues: { settings: template?.settings ?? { role: "developer" } },
    resolver: templateResolver
  });
  const { errors, isSubmitting } = useFormState({ control });
  const text = ui().team;

  const save = useMutation({
    mutationFn: (input: TemplateInput) => unwrap(template ? updateTemplate(template.id, input) : createTemplate(input)),
    onSuccess() {
      toast.success(text.templateSaved);
      void queryClient.invalidateQueries({ queryKey: queries.templates().queryKey, refetchType: "none" });
      return navigate({ to: "/zespol" });
    }
  });

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(removeTemplate(id)),
    onError: (error) => setError("root.server", { message: error.message }),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: queries.templates().queryKey, refetchType: "none" });
      return navigate({ to: "/zespol" });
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
      <h1 className="text-heading-h1">{template ? text.templateTitle(template.settings.name) : text.newTemplate}</h1>
      {template && template.usedIn.length > 0 ? (
        <p className="text-mute">{text.templateChange([...new Set(template.usedIn)].join(", "))}</p>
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
        <SaveError messages={[errors.settings?.message, errors.root?.server?.message]} title={ui().common.failed} />
        <Button className="self-start" loading={isSubmitting} type="submit">
          {text.saveTemplate}
        </Button>
      </form>
      {template && template.usedIn.length === 0 ? (
        <ConfirmButton
          description={text.templateUnused}
          label={text.removeTemplate}
          onConfirm={() => remove.mutate(template.id)}
          title={text.removeTemplateTitle(template.settings.name)}
        />
      ) : null}
    </>
  );
}
