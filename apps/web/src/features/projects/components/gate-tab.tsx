import { Button } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { GateRun, GateRunSummary, Project } from "@szumworks/shared/schemas/project";
import { FolderState, GateStatus, StepStatus } from "@szumworks/shared/types/project";
import { gateSteps, prepareSteps } from "@szumworks/shared/utils/gate-steps";
import i18next from "i18next";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, PlayIcon, TriangleAlertIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { GateSteps } from "~/components/ui/gate-steps";
import { formatDuration } from "~/utils/format";
import { gateProgress } from "../utils/gate-progress";
import { GateHistory } from "./gate-history";

type Headline = { title: string; lead: string; icon: React.ReactNode };

function headline(project: Project, run: GateRun | null): Headline {
  if (!run) {
    return {
      icon: <CircleDashedIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />,
      lead: i18next.t("projects:gate.lead.never", {
        branch: project.mainBranch,
        count: prepareSteps(project).length + gateSteps(project).length
      }),
      title: i18next.t("projects:gate.never")
    };
  }
  const values = {
    commit: run.commit.slice(0, 7),
    duration: run.finishedAt ? formatDuration(Date.parse(run.finishedAt) - Date.parse(run.startedAt)) : "",
    ref: run.ref,
    time: formatDateTime(run.startedAt, "medium")
  };
  switch (run.status) {
    case GateStatus.RUNNING:
      return {
        icon: null,
        lead: i18next.t("projects:gate.lead.running", values),
        title: i18next.t("projects:gate.headline.running", gateProgress(run.steps))
      };
    case GateStatus.PASSED:
      return {
        icon: <CircleCheckIcon aria-hidden="true" className="text-success size-5 shrink-0" />,
        lead: i18next.t("projects:gate.lead.finished", values),
        title: i18next.t("projects:gate.headline.passed")
      };
    case GateStatus.FAILED:
      return {
        icon: <CircleXIcon aria-hidden="true" className="text-error size-5 shrink-0" />,
        lead: i18next.t("projects:gate.lead.finished", values),
        title: i18next.t("projects:gate.headline.failed", {
          command: run.steps.find((step) => step.status === StepStatus.FAILED)?.command ?? ""
        })
      };
    default:
      return {
        icon: <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />,
        lead: i18next.t("projects:gate.lead.interrupted", values),
        title: i18next.t("projects:gate.headline.interrupted")
      };
  }
}

type GateTabProps = {
  project: Project;
  run: GateRun | null;
  /** The newest runs, which may include the last one. */
  history: Array<GateRunSummary>;
  onRun(): void;
};

/** The last gate run, or before the first one the commands it will run; below, the runs before it. */
export function GateTab({ project, run, history, onRun }: GateTabProps) {
  const { t } = useTranslation("projects");
  const { title, lead, icon } = headline(project, run);
  const running = run?.status === GateStatus.RUNNING;
  /** The history is asked for less often than the last run, so it may still call a finished one running. */
  const previous = history.filter((item) => item.id !== run?.id && item.status !== GateStatus.RUNNING);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-heading-h3 flex items-center gap-3">
              {icon}
              <span className="wrap-anywhere">{title}</span>
            </h2>
            <p className="text-mute">{lead}</p>
          </div>
          <Button
            disabled={running || project.folderState === FolderState.MISSING}
            loading={running}
            onClick={onRun}
            startIcon={<PlayIcon />}
          >
            {running ? t("gate.running") : t("page.runGate")}
          </Button>
        </div>
        <GateSteps
          /** What was opened or closed belongs to one run. */
          key={run?.id ?? "never"}
          moduleName={(path) => project.modules.find((module) => module.path === path)?.name}
          openFailed
          prepareCommand={project.prepareCommand}
          steps={run ? run.steps : [...prepareSteps(project), ...gateSteps(project)]}
        />
      </section>
      <GateHistory runs={previous} />
    </div>
  );
}
