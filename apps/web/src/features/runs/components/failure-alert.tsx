import { Alert, AlertDescription, AlertTitle } from "@szum-tech/design-system";
import type { Failure } from "@szumworks/shared/schemas/run";
import { CircleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

type FailureAlertProps = {
  failure: Failure;
};

/** Why a step could not go on, with what the tool said about it. */
export function FailureAlert({ failure }: FailureAlertProps) {
  const { t } = useTranslation("runs");

  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{t(`failures.${failure.code}`)}</AlertTitle>
      {failure.detail.trim() === "" ? null : (
        <AlertDescription className="min-w-0">
          <pre className="text-code max-h-64 overflow-auto wrap-anywhere whitespace-pre-wrap">{failure.detail}</pre>
        </AlertDescription>
      )}
    </Alert>
  );
}
