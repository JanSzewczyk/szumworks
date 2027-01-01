import { Alert, AlertDescription, AlertTitle, Button, Skeleton } from "@szum-tech/design-system";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import { useRefresh } from "~/hooks/use-refresh.ts";
import { ui } from "~/i18n/index.ts";

const RETRY_MS = 10_000;

export function PagePending() {
  return (
    <>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-48 w-full" />
    </>
  );
}

export function PageError({ error }: ErrorComponentProps) {
  const router = useRouter();
  /** The server may be restarting: the page comes back on its own. */
  useRefresh(RETRY_MS);

  return (
    <>
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{ui().app.loadFailed}</AlertTitle>
        <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
      </Alert>
      <Button className="self-start" onClick={() => void router.invalidate()} variant="outline">
        {ui().app.retry}
      </Button>
    </>
  );
}
