import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { EMPTY_OUTCOME } from "@szumworks/shared/constants/run";
import type { RunDetails } from "@szumworks/shared/schemas/run";
import { RunFlow } from "@szumworks/shared/types/flow";
import { RunStatus } from "@szumworks/shared/types/run";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { AfterMerge } from "../components/after-merge";
import { ChangesTab } from "../components/changes-tab";
import { DocumentsTab } from "../components/documents-tab";
import { NextStep } from "../components/next-step";
import { ResultTab } from "../components/result-tab";
import { RunFacts } from "../components/run-facts";
import { RunStatus as RunStatusBadge } from "../components/run-status";
import { SaveCase } from "../components/save-case";
import { StepsTab } from "../components/steps-tab";
import { STOPPABLE } from "../constants/labels";
import { useRunAction } from "../mutations/use-run-action";
import { useRun } from "../queries/use-run";
import { useRunLog } from "../queries/use-run-log";
import { isChange } from "../utils/run-view";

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

/** Only finished changes of the board can be repeated: successes and failures alike. */
function canBeCase({ run: { flow, status } }: RunDetails): boolean {
  const finished: Array<RunStatus> = [
    RunStatus.MERGED,
    RunStatus.DISCARDED,
    RunStatus.CLOSED,
    RunStatus.BLOCKED,
    RunStatus.STOPPED
  ];
  return (flow === RunFlow.TASK || flow === RunFlow.MODULES) && finished.includes(status);
}

type RunPageProps = {
  runId: string;
};

export function RunPage({ runId }: RunPageProps) {
  const details = useRun(runId);
  const { t } = useTranslation("runs");
  const { documents, run, steps } = details;
  const isFeature = run.flow === RunFlow.FEATURE;
  const log = useRunLog(run.id);
  const stop = useRunAction(run.id);
  const hasChange = isChange(run);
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
          {canBeCase(details) ? <SaveCase runId={run.id} /> : null}
          {STOPPABLE.has(run.status) ? (
            <Button loading={stop.isPending} onClick={() => stop.mutate({ type: "stop" })} variant="outline">
              {t("stop")}
            </Button>
          ) : null}
        </div>
        <RunFacts run={run} />
      </header>

      <NextStep details={details} key={`${run.status}:${steps.at(-1)?.id ?? ""}`} />
      {run.status === RunStatus.MERGED ? (
        <AfterMerge outcome={details.outcome ?? EMPTY_OUTCOME} runId={run.id} />
      ) : null}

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
