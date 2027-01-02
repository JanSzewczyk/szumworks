import { Button, toast } from "@szum-tech/design-system";
import type { TemplateInput } from "@szumworks/shared/schemas/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember } from "@szumworks/shared/utils/member";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SaveError } from "~/components/ui/save-error";
import { SettingsFields } from "../components/settings-fields";
import { useAddAgent } from "../mutations/use-add-agent";
import { useAgentCatalog } from "../queries/use-agent-catalog";
import { useMemberDefaults } from "../queries/use-member-defaults";
import { type TemplateValues, templateResolver } from "../schemas/template-resolver";

/** A new agent. */
export function TemplatePage() {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const catalog = useAgentCatalog();
  const limits = useMemberDefaults();
  const { control, handleSubmit, setError } = useForm<TemplateValues, unknown, TemplateInput>({
    defaultValues: { settings: { role: "developer" } },
    resolver: templateResolver
  });
  const { errors, isSubmitting } = useFormState({ control });

  const add = useAddAgent({
    onAdded() {
      toast.success(t("templateSaved"));
      return navigate({ to: "/team" });
    }
  });

  async function submit(settings: TemplateInput): Promise<void> {
    try {
      await add.mutateAsync(settings);
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <>
      <h1 className="text-heading-h1">{t("newTemplate")}</h1>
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
    </>
  );
}
