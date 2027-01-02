import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  Spinner
} from "@szum-tech/design-system";
import type { Template } from "@szumworks/shared/schemas/team";
import { CircleAlertIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { projectNames } from "../utils/project-names";

type RemoveAgentDialogProps = {
  agent: Pick<Template, "builtin" | "settings" | "usedIn">;
  isOpen: boolean;
  isPending: boolean;
  /** Why the server refused. */
  error: string | null;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  onOpenChange(open: boolean): void;
  onRemove(): void;
};

/** Asks before an agent is removed, or says why it has to stay. */
export function RemoveAgentDialog({
  agent,
  isOpen,
  isPending,
  error,
  returnFocusRef,
  onOpenChange,
  onRemove
}: RemoveAgentDialogProps) {
  const { t } = useTranslation(["team", "common"]);
  const projects = projectNames(agent);
  const isInUse = projects.length > 0;
  const isBlocked = agent.builtin !== null || isInUse;

  function hint(): string {
    if (agent.builtin !== null) return t("removeAgent.builtin");
    return isInUse ? t("removeAgent.inUse", { projects: projects.join(", ") }) : t("removeAgent.unused");
  }

  return (
    <AlertDialog onOpenChange={(next) => (isPending ? undefined : onOpenChange(next))} open={isOpen}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          /** There is no trigger: the menu item that opened the dialog is gone by now. */
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {t("removeAgent.title", { name: agent.settings.name })}
          </AlertDialogTitle>
          <AlertDialogDescription>{hint()}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && !isBlocked ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{t("common:failed")}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("common:cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isBlocked || isPending}
            onClick={(event) => {
              /** The dialog stays up until the server answers. */
              event.preventDefault();
              onRemove();
            }}
            variant="error"
          >
            {isPending ? <Spinner aria-hidden="true" /> : null}
            {isPending ? t("removeAgent.pending") : t("removeAgent.label")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
