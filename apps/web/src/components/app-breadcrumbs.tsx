import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { useBreadcrumbTrail } from "./use-breadcrumb-trail.ts";

export function AppBreadcrumbs() {
  const { t } = useTranslation("app");
  const trail = useBreadcrumbTrail();

  return (
    <Breadcrumb aria-label={t("breadcrumbs")} className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {trail.map((crumb, index) => (
          <React.Fragment key={crumb.link?.to ?? "page"}>
            {index > 0 ? <BreadcrumbSeparator className="max-sm:hidden" /> : null}
            <BreadcrumbItem className={crumb.link ? "shrink-0 max-sm:hidden" : "min-w-0"}>
              {crumb.link ? (
                <BreadcrumbLink asChild>
                  <Link {...crumb.link}>{crumb.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
