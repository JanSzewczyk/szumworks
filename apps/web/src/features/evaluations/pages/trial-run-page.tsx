import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { RunDetails } from "@szumworks/shared/schemas/run";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { queries } from "~/api/queries";
import { ChangesTab } from "~/features/runs/components/changes-tab";
import { RunStatus } from "~/features/runs/components/run-status";
import { StepsTab } from "~/features/runs/components/steps-tab";
import { useRunLog } from "~/features/runs/hooks/use-run";
import { formatDuration, formatUsd } from "~/utils/format";
import { transcriptUrl } from "../api/evaluations";

type TrialRunPageProps = {
  details: RunDetails;
};

/** What a trial did, to check its score by. Nothing can be done with it. */
export function TrialRunPage({ details: { run, steps } }: TrialRunPageProps) {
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
          <ChangesTab query={queries.trialDiff} run={run} />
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
