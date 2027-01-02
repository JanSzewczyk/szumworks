import { useTranslation } from "react-i18next";

import { AgentFormDialog, type AgentFormDialogProps } from "./agent-form-dialog";

type AddAgentDialogProps = Omit<AgentFormDialogProps, "agent" | "hint" | "isBaseMissing" | "submitLabel" | "title">;

/** A new agent: what it is made from, then how it is set. */
export function AddAgentDialog(props: AddAgentDialogProps) {
  const { t } = useTranslation("team");

  return <AgentFormDialog {...props} agent={null} submitLabel={t("addTemplate")} title={t("addTemplate")} />;
}
