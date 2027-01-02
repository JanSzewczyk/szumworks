import { Alert, AlertDescription, AlertTitle, Skeleton } from "@szum-tech/design-system";
import { CircleAlertIcon } from "lucide-react";

type CardLoadingProps = {
  error: Error | null;
  /** The title of the error. */
  failed: string;
};

/** Stands in for the content of a card that reads its own data. */
export function CardLoading({ error, failed }: CardLoadingProps) {
  return error ? (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{failed}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  ) : (
    <Skeleton className="h-32 w-full" />
  );
}
