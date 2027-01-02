import type { Template } from "@szumworks/shared/schemas/team";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { projectNames } from "../utils/project-names";
import { AgentFormDialog, type AgentFormDialogProps } from "./agent-form-dialog";

type EditAgentDialogProps = Omit<AgentFormDialogProps, "agent" | "hint" | "submitLabel" | "title"> & {
  agent: Pick<Template, "settings" | "usedIn">;
};

/** Everything an agent is set to. It names the projects that get the change. */
export function EditAgentDialog(props: EditAgentDialogProps) {
  const { t } = useTranslation("team");
  /** The page gets the saved agent a moment before the dialog closes. */
  const [agent] = React.useState(props.agent);
  const projects = projectNames(agent);

  return (
    <AgentFormDialog
      {...props}
      agent={agent.settings}
      hint={projects.length > 0 ? t("templateChange", { projects: projects.join(", ") }) : t("notUsed")}
      title={agent.settings.name}
    />
  );
}
