import { Button, Card, CardAction, CardContent, CardHeader, CardTitle, Skeleton } from "@szum-tech/design-system";
import type { Autonomy } from "@szumworks/shared/schemas/autonomy";
import type { ProjectDiscovery } from "@szumworks/shared/schemas/improvement";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { useAutonomy, useDiscovery } from "~/features/autonomy";
import { Facts } from "./facts";

/** What a request has so far. */
type Loaded<T> = { data: T | undefined; error: Error | null };

type AutonomyCardViewProps = {
  projectId: string;
  autonomy: Loaded<Autonomy>;
  discovery: Loaded<Array<ProjectDiscovery>>;
};

export function AutonomyCardView({ projectId, autonomy, discovery }: AutonomyCardViewProps) {
  const { t } = useTranslation("projects");

  function shown<T>({ data, error }: Loaded<T>, value: (data: T) => React.ReactNode): React.ReactNode {
    if (data !== undefined) return value(data);
    return error ? (
      <span className="text-error">{t("config.unread", { message: error.message })}</span>
    ) : (
      <Skeleton className="h-5 w-32" />
    );
  }

  function merging({ isAllowed, projects }: Autonomy): React.ReactNode {
    const enabled = projects.find((item) => item.projectId === projectId)?.isEnabled ?? false;
    if (!enabled) return <span className="text-muted-foreground">{t("config.merging.off")}</span>;
    return isAllowed ? t("config.merging.on") : t("config.merging.held");
  }

  function notes(items: Array<ProjectDiscovery>): React.ReactNode {
    const folder = items.find((item) => item.projectId === projectId)?.notesFolder;
    return folder ? (
      <code className="text-code break-all">{folder}</code>
    ) : (
      <span className="text-muted-foreground">{t("config.none")}</span>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("config.autonomy")}</CardTitle>
        <CardAction>
          <Button asChild size="sm" variant="outline">
            <Link search={{ group: "autonomy" }} to="/settings">
              {t("config.openSettings")}
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Facts
          rows={[
            { label: t("config.autoMerge"), value: shown(autonomy, merging) },
            { label: t("config.notes"), value: shown(discovery, notes) }
          ]}
        />
      </CardContent>
    </Card>
  );
}

export function AutonomyCard({ projectId }: { projectId: string }) {
  const autonomy = useAutonomy();
  const discovery = useDiscovery();

  return <AutonomyCardView autonomy={autonomy} discovery={discovery} projectId={projectId} />;
}
