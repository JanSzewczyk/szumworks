import { Alert, AlertDescription, AlertTitle, Button } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import type { WorkItem } from "@szumworks/shared/schemas/work";
import type { CheckKind } from "@szumworks/shared/types/check";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunStatus } from "@szumworks/shared/types/run";
import { WorkKind, WorkState } from "@szumworks/shared/types/work";
import { Link } from "@tanstack/react-router";
import { PlusIcon, PowerOffIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { Section } from "~/components/ui/section";
import { isHeld, useHeldRow } from "~/features/factory";
import { formatPlanned } from "~/utils/format-when";
import type { WorkEntry } from "./work-row";
import { WorkTable } from "./work-table";

/** What the state and the last column say about a piece of work. */
type Row = Pick<WorkEntry, "end" | "state">;

type CheckRef = { kind: CheckKind; projectId: string };

type WorkTabProps = {
  /** In the order the server settled. */
  work: Array<WorkItem>;
  isFactoryOn: boolean;
  projects: Array<Project>;
  runs: Array<RunSummary>;
  tasks: Array<Task>;
  now: Date;
  /** Puts a planned check in the queue. */
  onQueue(check: CheckRef): void;
  /** The check on its way there. */
  queueing: CheckRef | null;
};

/** What the foreman and the guard do and what is before them, in one table. */
export function WorkTab({ work, isFactoryOn, projects, runs, tasks, now, onQueue, queueing }: WorkTabProps) {
  const { t } = useTranslation(["work", "factory", "runs"]);
  const heldRow = useHeldRow({ projects, runs, tasks });

  /** A run that waits for an answer or for the limit of Claude keeps its place, but nobody works on it. */
  function workingRow({ checkKind, runStatus, startedAt, step }: WorkItem): Row {
    if (runStatus === RunStatus.WAITING_ANSWER || runStatus === RunStatus.WAITING_LIMIT) {
      const waitsFor = runStatus === RunStatus.WAITING_ANSWER ? "user" : "limit";
      return { state: { phase: "working", text: t(`runs:status.${runStatus}`), waitsFor } };
    }
    const stepText = step ? t(`runs:steps.${step}`) : t("runs:status.running");
    return {
      end: startedAt ? (
        /* A quick check is over in seconds, a step of a run takes minutes. */
        <span className="text-muted-foreground tabular-nums">
          <Elapsed rough={checkKind === null} since={startedAt}>
            {(duration) => duration}
          </Elapsed>
        </span>
      ) : null,
      state: { phase: "working", text: checkKind ? t("checking") : stepText }
    };
  }

  function queuedRow({ detail, reason }: WorkItem): Row {
    if (reason === HoldReason.FACTORY_OFF) return { state: { isOff: true, phase: "queued" } };
    const why = detail || (reason ? t(`runs:holds.${reason}`) : "");
    return { state: { phase: "queued", why } };
  }

  function plannedRow({ checkKind: kind, plannedAt, projectId, title }: WorkItem, projectName: string): Row {
    return {
      end: kind ? (
        <Button
          aria-label={t("toQueueOf", { check: title, project: projectName })}
          disabled={queueing?.kind === kind && queueing.projectId === projectId}
          onClick={() => onQueue({ kind, projectId })}
          size="sm"
          variant="ghost"
        >
          <PlusIcon />
          <span className="max-lg:hidden">{t("toQueue")}</span>
        </Button>
      ) : null,
      state: { phase: "planned", text: plannedAt ? formatPlanned(plannedAt, now) : "" }
    };
  }

  function rowOf(item: WorkItem, projectName: string): Row {
    if (isHeld(item)) return heldRow(item);
    if (item.state === WorkState.WORKING) return workingRow(item);
    return item.state === WorkState.PLANNED ? plannedRow(item, projectName) : queuedRow(item);
  }

  function entryOf(item: WorkItem): WorkEntry {
    const { agent, key, kind, priority, projectId, runId, taskId, title } = item;
    const projectName = projects.find((project) => project.id === projectId)?.name ?? "";
    return {
      ...rowOf(item, projectName),
      agent,
      key,
      /** Only recurring work has none; that of a removed task is not known. */
      priority: priority ?? (kind === WorkKind.ROUTINE ? null : undefined),
      projectName,
      runId,
      taskId,
      title
    };
  }

  return (
    <>
      {isFactoryOn ? null : (
        <Alert>
          <PowerOffIcon />
          <AlertTitle>{t("factory:foreman.offTitle")}</AlertTitle>
          <AlertDescription>
            <p>
              {t("offHint")}{" "}
              <Link className="text-foreground underline underline-offset-4" to="/team/foreman">
                {t("toForeman")}
              </Link>
            </p>
          </AlertDescription>
        </Alert>
      )}
      <Section title={t("queue")}>
        <WorkTable entries={work.map(entryOf)} heading={t("work")} label={t("label")} nothing={t("nothing")} />
      </Section>
    </>
  );
}
