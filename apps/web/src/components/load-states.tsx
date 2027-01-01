import { Alert, AlertDescription, AlertTitle, Skeleton } from "@szum-tech/design-system";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";

export function PagePending() {
  return (
    <>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-48 w-full" />
    </>
  );
}

export function PageError({ error }: ErrorComponentProps) {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>Nie udało się wczytać strony</AlertTitle>
      <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
    </Alert>
  );
}
