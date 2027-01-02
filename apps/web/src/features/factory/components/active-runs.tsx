import { Spinner } from "@szum-tech/design-system";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { RunStatus } from "@szumworks/shared/types/run";
import { Link } from "@tanstack/react-router";
import { HandIcon, PauseIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { PriorityIcon } from "~/features/tasks";
import { priorityOf } from "../utils/foreman-work";

function RunMark({ status }: Pick<RunSummary, "status">) {
  const size = "mt-0.5 size-4 shrink-0";
  if (status === RunStatus.RUNNING) return <Spinner aria-hidden="true" className={`text-primary-text ${size}`} />;
  return status === RunStatus.WAITING_ANSWER ? (
    <HandIcon aria-hidden="true" className={`text-warning-text ${size}`} />
  ) : (
    <PauseIcon aria-hidden="true" className={`text-muted-foreground ${size}`} />
  );
}

type RunTileProps = {
  run: RunSummary;
  tasks: Array<Task>;
};

/** The step and its time only while an agent works: a run that waits for an answer or a limit keeps its place too. */
function RunTile({ run, tasks }: RunTileProps) {
  const { t } = useTranslation("runs");
  const step = run.status === RunStatus.RUNNING ? run.currentStep : null;
  const priority = priorityOf(run, tasks);

  return (
    <li className="border-border bg-card flex min-h-28 flex-col gap-2 rounded border p-4">
      <div className="flex items-start gap-2">
        <RunMark status={run.status} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            className="text-body-sm font-medium wrap-anywhere hover:underline"
            params={{ runId: run.id }}
            to="/runs/$runId"
          >
            {run.task.title}
          </Link>
          <span className="text-small wrap-anywhere">
            {[run.projectName, run.currentStep?.memberName].filter(Boolean).join(", ")}
          </span>
        </div>
        {priority === undefined ? null : <PriorityIcon priority={priority} />}
      </div>
      <div className="text-small mt-auto flex flex-wrap justify-between gap-2">
        <span>{step ? t(`steps.${step.kind}`) : t(`status.${run.status}`)}</span>
        {step ? (
          <span className="tabular-nums">
            <Elapsed rough since={step.startedAt}>
              {(duration) => duration}
            </Elapsed>
          </span>
        ) : null}
      </div>
    </li>
  );
}

type ActiveRunsProps = {
  runs: Array<RunSummary>;
  tasks: Array<Task>;
  /** Places nobody has taken. */
  free: number;
};

export function ActiveRuns({ runs, tasks, free }: ActiveRunsProps) {
  const { t } = useTranslation("factory");

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {runs.map((run) => (
        <RunTile key={run.id} run={run} tasks={tasks} />
      ))}
      {free > 0 ? (
        <li className="border-border text-body-sm text-muted-foreground flex min-h-28 items-center justify-center rounded border border-dashed p-4">
          {t("foreman.free", { count: free })}
        </li>
      ) : null}
    </ul>
  );
}
