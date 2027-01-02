import { zodResolver } from "@hookform/resolvers/zod";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Limits, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import * as React from "react";
import { useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormDialog } from "~/components/ui/form-dialog";
import { SaveError } from "~/components/ui/save-error";
import { AgentFormSchema, type AgentFormValues } from "../schemas/agent-form";
import { agentInput, agentValues } from "../utils/agent-input";
import { projectNames } from "../utils/project-names";
import { AgentFields } from "./agent-fields";

type EditAgentDialogProps = {
  agent: Pick<Template, "settings" | "usedIn">;
  /** Of what every project can use. */
  catalog: AgentCatalog;
  isBaseMissing: boolean;
  /** What the agent follows where it sets nothing. */
  limits: Limits;
  /** Rejects when it was refused, and the dialog shows why. */
  onSave(input: TemplateInput): Promise<unknown>;
  onClose(): void;
  onReturnFocus(): void;
};

export function EditAgentDialog({
  catalog,
  isBaseMissing,
  limits,
  onSave,
  onClose,
  onReturnFocus,
  ...props
}: EditAgentDialogProps) {
  const { t } = useTranslation(["team", "common"]);
  /** The page gets the saved agent a moment before the dialog closes. */
  const [agent] = React.useState(props.agent);
  const { control, handleSubmit, setError, setValue } = useForm<AgentFormValues>({
    defaultValues: agentValues(agent.settings, limits),
    resolver: zodResolver(AgentFormSchema)
  });
  const { errors, isDirty, isSubmitting } = useFormState({ control });
  const projects = projectNames(agent);

  async function submit(values: AgentFormValues): Promise<void> {
    try {
      await onSave(agentInput(values, agent.settings, limits));
      onClose();
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <FormDialog
      error={<SaveError messages={[errors.root?.server?.message]} title={t("common:notSaved")} />}
      hint={projects.length > 0 ? t("templateChange", { projects: projects.join(", ") }) : t("notUsed")}
      isDirty={isDirty}
      isSaving={isSubmitting}
      onClose={onClose}
      onReturnFocus={onReturnFocus}
      onSubmit={(event) => void handleSubmit(submit)(event)}
      title={agent.settings.name}
    >
      <AgentFields catalog={catalog} control={control} isBaseMissing={isBaseMissing} setValue={setValue} />
    </FormDialog>
  );
}
