import { Badge, Spinner } from "@szum-tech/design-system";
import { CircleXIcon, HandIcon, PowerOffIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { AgentMark } from "../utils/agent-list";

type AgentStateProps = {
  mark: AgentMark;
};

export function AgentState({ mark }: AgentStateProps) {
  const { t } = useTranslation("team");

  switch (mark.kind) {
    case "working":
      return (
        <Badge>
          <Spinner aria-hidden="true" data-icon="inline-start" />
          {t("working")}
        </Badge>
      );
    case "user":
      return (
        <Badge variant="warning">
          <HandIcon aria-hidden="true" data-icon="inline-start" />
          {t("waitingUser")}
        </Badge>
      );
    case "off":
      return (
        <Badge variant="secondary">
          <PowerOffIcon aria-hidden="true" data-icon="inline-start" />
          {t("off")}
        </Badge>
      );
    default:
      return (
        <Badge variant="error">
          <CircleXIcon aria-hidden="true" data-icon="inline-start" />
          {mark.kind === "problem" ? mark.text : t("noBase")}
        </Badge>
      );
  }
}
