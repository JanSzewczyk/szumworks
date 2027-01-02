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
  Button,
  Spinner
} from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

type RemoveProjectDialogProps = {
  open: boolean;
  projectId: string;
  name: string;
  /** An open run holds the project, and the server refuses to remove it. */
  blocked: boolean;
  /** The server removes the project only after the gate ends. */
  gateRunning: boolean;
  pending: boolean;
  error: string | null;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  onOpenChange(open: boolean): void;
  onRemove(): void;
};

export function RemoveProjectDialog({
  open,
  projectId,
  name,
  blocked,
  gateRunning,
  pending,
  error,
  returnFocusRef,
  onOpenChange,
  onRemove
}: RemoveProjectDialogProps) {
  const { t } = useTranslation(["projects", "common"]);

  return (
    <AlertDialog onOpenChange={(next) => (pending ? undefined : onOpenChange(next))} open={open}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          /** There is no trigger: the menu item that opened the dialog is gone by now. */
          event.preventDefault();
          returnFocusRef?.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t("page.removeTitle", { name })}</AlertDialogTitle>
          <AlertDialogDescription>
            {blocked ? t("remove.blocked") : t("page.removeHint")}
            {gateRunning && !blocked ? ` ${t("remove.waits")}` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{t("common:failed")}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("common:cancel")}</AlertDialogCancel>
          {blocked ? (
            <Button asChild variant="outline">
              <Link search={{ projectId }} to="/runs">
                {t("remove.viewRuns")}
              </Link>
            </Button>
          ) : null}
          <AlertDialogAction
            disabled={blocked || pending}
            onClick={(event) => {
              /** The dialog stays up until the server answers. */
              event.preventDefault();
              onRemove();
            }}
            variant="error"
          >
            {pending ? <Spinner aria-hidden="true" /> : null}
            {pending ? t("remove.pending") : t("page.remove")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
