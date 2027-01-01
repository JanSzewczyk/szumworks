import { Alert, AlertDescription, AlertTitle, Button, Skeleton } from "@szum-tech/design-system";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queryClient } from "~/api/queries.ts";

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
  const { t } = useTranslation("app");
  const router = useRouter();
  /** The server may be restarting: the page comes back on its own. */
  React.useEffect(() => {
    function retry(): void {
      void router.invalidate();
    }
    const timer = setInterval(retry, RETRY_MS);
    window.addEventListener("focus", retry);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", retry);
    };
  }, [router]);

  return (
    <>
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{t("loadFailed")}</AlertTitle>
        <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
      </Alert>
      <Button className="self-start" onClick={() => void router.invalidate()} variant="outline">
        {t("retry")}
      </Button>
    </>
  );
}

/** A reload that fails keeps what the page already shows, so say that it may be out of date. */
export function StaleNotice() {
  const { t } = useTranslation("app");
  const cache = queryClient.getQueryCache();
  const error = React.useSyncExternalStore(
    React.useCallback((onChange) => cache.subscribe(onChange), [cache]),
    () =>
      cache
        .findAll({ type: "active" })
        .find((query) => query.state.status === "error" && query.state.data !== undefined && !query.meta?.isExtra)
        ?.state.error ?? null
  );

  return error ? (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{t("loadFailed")}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  ) : null;
}
