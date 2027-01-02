import { Button, toast } from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Limits, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { SaveError } from "~/components/ui/save-error";
import { SettingsFields } from "../components/settings-fields";
import { useRemoveTemplate } from "../mutations/use-remove-template";
import { useSaveTemplate } from "../mutations/use-save-template";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { useTemplates } from "../queries/use-templates";
import { type TemplateValues, templateResolver } from "../schemas/template-resolver";
import { projectNames } from "../utils/project-names";

type TemplateEditorProps = {
  /** `null` while a new one is being written. */
  template: Template | null;
  catalog: AgentCatalog;
  limits: Limits;
};

function TemplateEditor({ template, catalog, limits }: TemplateEditorProps) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const { control, handleSubmit, setError } = useForm<TemplateValues, unknown, TemplateInput>({
    defaultValues: { settings: template?.settings ?? { role: "developer" } },
    resolver: templateResolver
  });
  const { errors, isSubmitting } = useFormState({ control });

  const save = useSaveTemplate(template, {
    onSaved() {
      toast.success(t("templateSaved"));
      return template
        ? navigate({ params: { agentId: template.id }, to: "/team/$agentId" })
        : navigate({ to: "/team" });
    }
  });

  const remove = useRemoveTemplate({
    onError: (error) => setError("root.server", { message: error.message }),
    onRemoved: () => navigate({ to: "/team" })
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
        <p className="text-mute">{t("templateChange", { projects: projectNames(template).join(", ") })}</p>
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
      {template && template.builtin === null && template.usedIn.length === 0 ? (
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

type TemplatePageProps = {
  /** "new" for one that is not there yet. */
  templateId: string;
  /** Shown when there is no such template. */
  fallback: React.ReactNode;
};

export function TemplatePage({ templateId, fallback }: TemplatePageProps) {
  const templates = useTemplates();
  const catalog = useAgentCatalog();
  const limits = useMemberDefaults();
  const template = templates.find((item) => item.id === templateId) ?? null;
  if (!template && templateId !== "new") return fallback;
  return <TemplateEditor catalog={catalog} key={template?.id ?? "new"} limits={limits} template={template} />;
}
