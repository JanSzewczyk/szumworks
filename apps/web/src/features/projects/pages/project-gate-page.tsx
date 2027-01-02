import { Alert, AlertDescription, AlertTitle } from "@szum-tech/design-system";
import { CircleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GateTab } from "../components/gate-tab";
import { useRunGate } from "../mutations/use-run-gate";
import { useGateRuns } from "../queries/use-gate-runs";
import { useWatchedProject } from "../queries/use-project";

export function ProjectGatePage({ projectId }: { projectId: string }) {
  const { t } = useTranslation("common");
  const { project, latestRun } = useWatchedProject(projectId);
  const history = useGateRuns(projectId);
  const gate = useRunGate(projectId);

  return (
    <>
      {gate.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("failed")}</AlertTitle>
          <AlertDescription>{gate.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <GateTab history={history} onRun={() => gate.mutate()} project={project} run={latestRun} />
    </>
  );
}
