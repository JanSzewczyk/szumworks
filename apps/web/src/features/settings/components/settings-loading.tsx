import { Alert, AlertDescription, AlertTitle, Skeleton } from "@szum-tech/design-system";
import { CircleAlertIcon } from "lucide-react";

import { SettingsSection } from "./settings-section";

type SettingsLoadingProps = { title: string; error: Error | null; failed: string };

/** Stands in for a section that asks GitHub or Docker. */
export function SettingsLoading({ title, error, failed }: SettingsLoadingProps) {
  return (
    <SettingsSection title={title}>
      <div className="py-4">
        {error ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{failed}</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        ) : (
          <Skeleton className="h-32 w-full" />
        )}
      </div>
    </SettingsSection>
  );
}
