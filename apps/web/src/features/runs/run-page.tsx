import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { makesChange, RunFlow } from "@szumworks/shared/flow";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import { type RunDetails, RunStatus } from "@szumworks/shared/run";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { stopRun } from "~/api/runs";
import { formatDuration, formatUsd } from "~/components/format";

import { ChangesTab } from "./changes-tab";
import { DocumentsTab } from "./documents-tab";
import { STOPPABLE } from "./labels";
import { NextStep, PullRequestLink } from "./next-step";
import { ResultTab } from "./result-tab";
import { RunStatus as RunStatusBadge } from "./run-status";
import { StepsTab } from "./steps-tab";
import { useRunAction, useRunLog } from "./use-run";

type FactProps = {
  label: string;
  children: React.ReactNode;
};

function Fact({ label, children }: FactProps) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-mute">{label}</dt>
      <dd className="text-body-sm wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Where there is something to look at: the result once it is ready, the work until then. */
function startTab({ documents, run: { flow, status } }: RunDetails): string {
  if (flow === RunFlow.FEATURE) return documents.length > 0 ? "result" : "steps";
  const ready: Array<RunStatus> = [
    RunStatus.WAITING_DECISION,
    RunStatus.PUBLISHED,
    RunStatus.MERGED,
    RunStatus.CLOSED,
    RunStatus.DISCARDED,
    RunStatus.REPORTED
  ];
  return ready.includes(status) ? "result" : "steps";
}

type RunPageProps = {
  details: RunDetails;
};

export function RunPage({ details }: RunPageProps) {
  const { t } = useTranslation("runs");
  const { documents, run, steps } = details;
  const isFeature = run.flow === RunFlow.FEATURE;
  const log = useRunLog(run.id);
  const stop = useRunAction();
  const hasChange = makesChange(run.flow) && run.status !== RunStatus.REPORTED;
  /** A slice shows what it was approved with. */
  const hasDocuments = !isFeature && documents.length > 0;
  const [tab, setTab] = React.useState<string | null>(null);

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col items-start gap-2">
            <h1 className="text-heading-h1 wrap-anywhere">{run.task.title}</h1>
            <RunStatusBadge status={run.status} />
          </div>
          {STOPPABLE.has(run.status) ? (
            <Button loading={stop.isPending} onClick={() => stop.mutate(() => stopRun(run.id))} variant="outline">
              {t("stop")}
            </Button>
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-4 sm:flex sm:flex-wrap sm:gap-x-10">
          <Fact label={t("project")}>
            <Link className="text-primary-text" params={{ projectId: run.projectId }} to="/projects/$projectId">
              {run.projectName}
            </Link>
            {run.modulePath === null ? null : `, ${run.modulePath}`}
          </Fact>
          {run.task.parentId ? (
            <Fact label={t("feature")}>
              <Link className="text-primary-text" search={{ task: run.task.parentId }} to="/tasks">
                {t("openFeature")}
              </Link>
            </Fact>
          ) : null}
          {run.modulePaths.length > 1 ? (
            <Fact label={t("moduleOrder")}>
              <ol className="list-inside list-decimal">
                {run.modulePaths.map((path) => (
                  <li key={path}>{path}</li>
                ))}
              </ol>
            </Fact>
          ) : null}
          <Fact label={t("startedAt")}>{formatDateTime(run.createdAt, "short")}</Fact>
          <Fact label={t("workTime")}>{formatDuration(run.durationMs)}</Fact>
          <Fact label={t("cost")}>{formatUsd(run.costUsd)}</Fact>
          {hasChange ? (
            <Fact label={t("branch")}>
              <code className="text-code">{run.branch}</code>
            </Fact>
          ) : null}
          {run.prUrl && run.status !== RunStatus.PUBLISHED ? (
            <Fact label={t("pullRequestLabel")}>
              <PullRequestLink url={run.prUrl} />
            </Fact>
          ) : null}
        </dl>
      </header>

      <NextStep details={details} key={`${run.status}:${steps.at(-1)?.id ?? ""}`} />

      <Tabs className="gap-6" onValueChange={setTab} value={tab ?? startTab(details)}>
        <TabsList variant="line">
          <TabsTrigger value="result">{isFeature ? t("documents.title") : t("tabs.result")}</TabsTrigger>
          {hasChange ? <TabsTrigger value="changes">{t("tabs.changes")}</TabsTrigger> : null}
          {hasDocuments ? <TabsTrigger value="documents">{t("documents.title")}</TabsTrigger> : null}
          <TabsTrigger value="steps">{t("tabs.steps")}</TabsTrigger>
        </TabsList>
        <TabsContent value="result">
          <ResultTab details={details} />
        </TabsContent>
        {hasChange ? (
          <TabsContent value="changes">
            <ChangesTab run={run} />
          </TabsContent>
        ) : null}
        {hasDocuments ? (
          <TabsContent value="documents">
            <DocumentsTab details={details} />
          </TabsContent>
        ) : null}
        <TabsContent value="steps">
          <StepsTab log={log} run={run} steps={steps} />
        </TabsContent>
      </Tabs>
    </>
  );
}
