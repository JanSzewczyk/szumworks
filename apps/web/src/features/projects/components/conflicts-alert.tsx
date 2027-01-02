import { Alert, AlertDescription, AlertTitle } from "@szum-tech/design-system";
import { TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Places where the repository says two different things, which only its owner can settle. */
export function ConflictsAlert({ conflicts }: { conflicts: Array<string> }) {
  const { t } = useTranslation("projects");

  return conflicts.length > 0 ? (
    <Alert>
      <TriangleAlertIcon />
      <AlertTitle>{t("scan.conflicts")}</AlertTitle>
      <AlertDescription>
        <ul className="wrap-anywhere">
          {conflicts.map((conflict) => (
            <li key={conflict}>{conflict}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  ) : null;
}
