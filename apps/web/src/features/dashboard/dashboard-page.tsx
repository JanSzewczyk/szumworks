import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle
} from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/check";
import type { Project } from "@szumworks/shared/project";
import type { Task } from "@szumworks/shared/task";
import { Link } from "@tanstack/react-router";
import { InfoIcon } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";

import { attention } from "./attention";

type DashboardPageProps = {
  projects: Array<Project>;
  tasks: Array<Task>;
  checks: Array<Check>;
};

export function DashboardPage({ projects, tasks, checks }: DashboardPageProps) {
  const { t } = useTranslation(["dashboard", "common"]);
  const waiting = attention(projects, tasks, checks);
  const guarded = checks.some((check) => check.enabled);

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      {projects.length > 0 && !guarded ? (
        <Alert>
          <InfoIcon />
          <AlertTitle>{t("guardOff")}</AlertTitle>
          <AlertDescription>
            <Trans components={{ teamLink: <Link to="/team" /> }} i18nKey="guardOffHint" t={t} />
          </AlertDescription>
        </Alert>
      ) : null}
      {waiting.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{projects.length === 0 ? t("common:noProjects") : t("nothingWaits")}</EmptyTitle>
            <EmptyDescription>
              {projects.length === 0 ? <Link to="/projects/new">{t("addFirst")}</Link> : t("emptyHint")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {waiting.map(({ project, reasons }) => (
            <Card key={project.id}>
              <CardHeader>
                <CardTitle>
                  <Link params={{ projectId: project.id }} to="/projects/$projectId">
                    {project.name}
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2">
                  {reasons.map((reason) => (
                    <li className="flex flex-wrap items-center gap-2" key={reason.key}>
                      {reason.urgent ? <Badge variant="error">{t("urgent")}</Badge> : null}
                      {reason.taskId ? (
                        <Button
                          asChild
                          className="text-primary-text h-auto px-0 text-left whitespace-normal"
                          variant="link"
                        >
                          <Link search={{ task: reason.taskId }} to="/tasks">
                            {reason.text}
                          </Link>
                        </Button>
                      ) : (
                        <span className="text-body-sm">{reason.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
