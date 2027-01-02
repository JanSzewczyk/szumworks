import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import { makesChange, type RunDetails, RunStatus } from "@szumworks/shared/run";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { stopRun } from "~/api/runs";
import { formatDuration, formatUsd } from "~/components/format";

import { ChangesTab } from "./changes-tab";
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
function startTab(status: RunStatus): string {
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
  const { run, steps } = details;
  const log = useRunLog(run.id);
  const stop = useRunAction();
  const hasChange = makesChange(run.flow) && run.status !== RunStatus.REPORTED;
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

      <NextStep details={details} key={run.status} />

      <Tabs className="gap-6" onValueChange={setTab} value={tab ?? startTab(run.status)}>
        <TabsList variant="line">
          <TabsTrigger value="result">{t("tabs.result")}</TabsTrigger>
          {hasChange ? <TabsTrigger value="changes">{t("tabs.changes")}</TabsTrigger> : null}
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
        <TabsContent value="steps">
          <StepsTab flow={run.flow} log={log} steps={steps} />
        </TabsContent>
      </Tabs>
    </>
  );
}
