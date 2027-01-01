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
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  toast
} from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { InfoIcon } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { switchFactory } from "~/features/factory/api/factory";
import { RunStatus } from "~/features/runs/components/run-status";
import { FactoryBar } from "../components/factory-bar";
import { ReadyList } from "../components/ready-list";
import { type Attention, attention, working } from "../utils/attention";

type ReasonTextProps = {
  reason: Attention["reasons"][number];
};

/** Leads to the run or the task that waits, when there is one. */
function ReasonText({ reason }: ReasonTextProps) {
  if (!(reason.runId || reason.taskId)) return <span className="text-body-sm">{reason.text}</span>;
  return (
    <Button
      asChild
      className="text-primary-text h-auto min-w-0 shrink px-0 text-left wrap-anywhere whitespace-normal"
      variant="link"
    >
      {reason.runId ? (
        <Link params={{ runId: reason.runId }} to="/runs/$runId">
          {reason.text}
        </Link>
      ) : (
        <Link search={{ task: reason.taskId ?? "" }} to="/tasks">
          {reason.text}
        </Link>
      )}
    </Button>
  );
}

type DashboardPageProps = {
  projects: Array<Project>;
  tasks: Array<Task>;
  checks: Array<Check>;
  runs: Array<RunSummary>;
  factory: FactoryState;
};

export function DashboardPage({ projects, tasks, checks, runs, factory }: DashboardPageProps) {
  const { t } = useTranslation(["dashboard", "common", "runs"]);
  const waiting = attention({ checks, projects, runs, tasks });
  const inProgress = working(runs);
  const guarded = checks.some((check) => check.enabled);

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => unwrap(switchFactory(enabled)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.factory().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.runs().queryKey })
      ])
  });

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      {projects.length > 0 ? (
        <FactoryBar factory={factory} onSwitch={(enabled) => toggle.mutate(enabled)} pending={toggle.isPending} />
      ) : null}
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
                      <ReasonText reason={reason} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {inProgress.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-heading-h3">{t("working")}</h2>
          <ItemGroup>
            {inProgress.map((run) => (
              <Item key={run.id} role="listitem" variant="outline">
                <ItemContent>
                  <ItemTitle>
                    <Link className="text-primary-text" params={{ runId: run.id }} to="/runs/$runId">
                      {run.task.title}
                    </Link>
                  </ItemTitle>
                  <ItemDescription>
                    {[
                      run.currentStep?.memberName,
                      run.currentStep ? t(`runs:steps.${run.currentStep.kind}`) : null,
                      run.projectName
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <RunStatus status={run.status} />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ) : null}
      {factory.enabled && factory.waiting.length > 0 ? (
        <ReadyList
          projectNames={new Map(projects.map((project) => [project.id, project.name]))}
          waiting={factory.waiting}
        />
      ) : null}
    </>
  );
}
