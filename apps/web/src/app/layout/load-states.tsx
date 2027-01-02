import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton
} from "@szum-tech/design-system";
import { type ErrorComponentProps, Link, useLocation, useRouter } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  CircleAlertIcon,
  FileQuestionMarkIcon,
  LockIcon,
  RefreshCwIcon,
  UnplugIcon
} from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { queryClient } from "~/lib/query-client";

import { errorView } from "~/utils/error-view";
import { useBreadcrumbTrail } from "./use-breadcrumb-trail";

const RETRY_MS = 10_000;

const ERROR_ICONS = { denied: LockIcon, failed: CircleAlertIcon, offline: UnplugIcon } as const;

export function PagePending() {
  return (
    <>
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-48 w-full" />
    </>
  );
}

type PageMessageProps = {
  icon: React.ReactNode;
  title: string;
  description: string;
  /** What the user can do next. */
  children: React.ReactNode;
};

/** Stands in for a whole page, so its title is the page's heading. */
function PageMessage({ icon, title, description, children }: PageMessageProps) {
  return (
    <Empty className="min-h-96">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>
          <h1 className="text-heading-h3">{title}</h1>
        </EmptyTitle>
        <EmptyDescription className="wrap-anywhere">{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">{children}</EmptyContent>
    </Empty>
  );
}

type DashboardLinkProps = {
  variant?: "default" | "outline";
};

function DashboardLink({ variant = "outline" }: DashboardLinkProps) {
  const { t } = useTranslation("app");

  return (
    <Button asChild variant={variant}>
      <Link to="/dashboard">{t("toDashboard")}</Link>
    </Button>
  );
}

type PageNotFoundProps = {
  /** What is missing, e.g. a project. The router passes on what `notFound()` got; an unknown address has none. */
  data?: unknown;
};

export function PageNotFound({ data }: PageNotFoundProps) {
  const { t } = useTranslation("app");
  const back = useBreadcrumbTrail().findLast((crumb) => crumb.link);

  return (
    <PageMessage
      description={t("notFoundHint")}
      icon={<FileQuestionMarkIcon />}
      title={typeof data === "string" ? data : t("noPage")}
    >
      {back ? (
        <Button asChild>
          <Link {...back.link}>
            <ArrowLeftIcon />
            {t("backTo", { label: back.label })}
          </Link>
        </Button>
      ) : null}
      <DashboardLink variant={back ? "outline" : "default"} />
    </PageMessage>
  );
}

export function PageError({ error }: ErrorComponentProps) {
  const { t } = useTranslation("app");
  const router = useRouter();
  const { pathname } = useLocation();
  const view = errorView(error);
  const Icon = ERROR_ICONS[view];
  const message = error instanceof Error ? error.message : String(error);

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
    <PageMessage
      description={view === "offline" ? t("offlineHint") : message}
      icon={<Icon />}
      title={t(`errorTitles.${view}`)}
    >
      <Button onClick={() => void router.invalidate()}>
        <RefreshCwIcon />
        {t("retry")}
      </Button>
      {pathname === "/dashboard" ? null : <DashboardLink />}
    </PageMessage>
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
      <AlertTitle>{t("errorTitles.failed")}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  ) : null;
}
