import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChangesTab, RunStatus, StepsTab, useRunLog, useTrialRun } from "~/features/runs";
import { formatDuration, formatUsd } from "~/utils/format";
import { transcriptUrl } from "../utils/transcript-url";

type TrialRunPageProps = {
  runId: string;
};

/** What a trial did, to check its score by. Nothing can be done with it. */
export function TrialRunPage({ runId }: TrialRunPageProps) {
  const { run, steps } = useTrialRun(runId);
  const { t } = useTranslation(["evaluations", "runs"]);
  const log = useRunLog(run.id, true);

  return (
    <>
      <header className="flex flex-col items-start gap-2">
        <h1 className="text-heading-h1 wrap-anywhere">{run.task.title}</h1>
        <RunStatus status={run.status} />
        <p className="text-mute">
          {t("runHint")} {formatDuration(run.durationMs)}, {formatUsd(run.costUsd)}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link to="/evaluations">{t("toEvaluations")}</Link>
        </Button>
      </header>
      <Tabs className="gap-6" defaultValue="changes">
        <TabsList variant="line">
          <TabsTrigger value="changes">{t("runs:tabs.changes")}</TabsTrigger>
          <TabsTrigger value="steps">{t("runs:tabs.steps")}</TabsTrigger>
        </TabsList>
        <TabsContent value="changes">
          <ChangesTab isTrial run={run} />
        </TabsContent>
        <TabsContent value="steps">
          <StepsTab
            log={log}
            run={run}
            steps={steps}
            transcriptUrl={(step) => (step.transcriptPath ? transcriptUrl(run.id, step.transcriptPath) : null)}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
