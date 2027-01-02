import {
  Alert,
  AlertDescription,
  AlertTitle,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Skeleton
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { formatDay } from "@szumworks/shared/i18n/language";
import type { Folder, FolderEntry, FolderListing } from "@szumworks/shared/schemas/folder";
import { CheckIcon, ChevronRightIcon, CircleAlertIcon, FolderGit2Icon, FolderIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { FolderRow } from "./folder-row";

export type FolderBrowserProps = {
  listing: FolderListing | undefined;
  /** Why the folder asked for cannot be shown. */
  error: string | null;
  /** `folder` picks the folder one is in, `repository` one of the repositories in it. */
  mode: "folder" | "repository";
  selected: string | null;
  /** The project's own folder: added already, and still a valid choice. */
  ownPath?: string | undefined;
  onOpen(path: string): void;
  onSelect(folder: Folder): void;
};

export function FolderBrowser({ listing, error, mode, selected, ownPath, onOpen, onSelect }: FolderBrowserProps) {
  const { t } = useTranslation("projects");

  if (error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("folders.unreadable")}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button onClick={() => onOpen("~")} size="sm" type="button" variant="outline">
          {t("folders.toHome")}
        </Button>
      </div>
    );
  }
  if (!listing) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const repositories = listing.folders.filter((entry) => entry.repository).length;

  function detail(entry: FolderEntry): React.ReactNode {
    if (entry.added && entry.path !== ownPath) return t("folders.added");
    if (!entry.repository) return null;
    return entry.changedAt
      ? t("folders.repositoryChanged", { date: formatDay(entry.changedAt) })
      : t("folders.repository");
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Breadcrumb aria-label={t("folders.trail")}>
        <BreadcrumbList>
          {listing.trail.map((step, index) => (
            <React.Fragment key={step.path}>
              {index > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem className="min-w-0">
                {index === listing.trail.length - 1 ? (
                  <BreadcrumbPage className="break-all">{step.name}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Button
                      className="text-muted-foreground h-auto p-0 font-normal break-all whitespace-normal"
                      onClick={() => onOpen(step.path)}
                      type="button"
                      variant="link"
                    >
                      {step.name}
                    </Button>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      {listing.folders.length === 0 ? (
        <p className="text-mute">{t("folders.empty")}</p>
      ) : (
        <ul className="border-border divide-border max-h-72 divide-y overflow-y-auto rounded border">
          {listing.folders.map((entry) => {
            const picks = mode === "repository" && entry.repository;
            const chosen = picks && entry.path === selected;
            return (
              <li key={entry.name}>
                <FolderRow
                  aria-pressed={picks ? chosen : undefined}
                  className={cn(chosen && "bg-accent")}
                  detail={detail(entry)}
                  disabled={picks && entry.added && entry.path !== ownPath}
                  icon={entry.repository ? <FolderGit2Icon /> : <FolderIcon />}
                  mark={
                    chosen ? (
                      <CheckIcon aria-hidden="true" className="text-primary-text size-4" />
                    ) : picks ? null : (
                      <ChevronRightIcon aria-hidden="true" className="text-muted-foreground size-4" />
                    )
                  }
                  name={entry.name}
                  onClick={() => (picks ? onSelect(entry) : onOpen(entry.path))}
                />
              </li>
            );
          })}
        </ul>
      )}
      {mode === "folder" ? <p className="text-mute">{t("folders.count", { count: repositories })}</p> : null}
    </div>
  );
}
