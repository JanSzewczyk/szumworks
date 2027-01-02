import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { RunStatus } from "~/features/runs";
import { PriorityIcon } from "~/features/tasks";
import { formatWhen } from "~/utils/format-when";
import { endOf, priorityOf } from "../utils/foreman-work";

type LastRunsProps = {
  /** Newest first. */
  runs: Array<RunSummary>;
  tasks: Array<Task>;
  now: Date;
};

export function LastRuns({ runs, tasks, now }: LastRunsProps) {
  const { t } = useTranslation(["factory", "common", "work"]);

  return (
    <Table aria-label={t("foreman.lastRuns")} className="lg:table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-10 pr-0" scope="col">
            <span className="sr-only">{t("work:priority")}</span>
          </TableHead>
          <TableHead scope="col">{t("work:task")}</TableHead>
          <TableHead className="max-lg:hidden lg:w-1/6" scope="col">
            {t("common:project")}
          </TableHead>
          <TableHead className="max-lg:hidden lg:w-1/4" scope="col">
            {t("foreman.finished")}
          </TableHead>
          <TableHead className="lg:w-1/6" scope="col">
            {t("foreman.result")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => {
          const priority = priorityOf(run, tasks);
          return (
            <TableRow className="relative" key={run.id}>
              <TableCell className="w-10 py-3 pr-0">
                {priority === undefined ? null : (
                  <span className="relative z-10 inline-flex align-middle">
                    <PriorityIcon priority={priority} />
                  </span>
                )}
              </TableCell>
              <TableCell className="py-3 whitespace-normal">
                <Link
                  className="font-medium wrap-anywhere after:absolute after:inset-0"
                  params={{ runId: run.id }}
                  to="/runs/$runId"
                >
                  {run.task.title}
                </Link>
              </TableCell>
              <TableCell className="wrap-anywhere whitespace-normal max-lg:hidden">{run.projectName}</TableCell>
              <TableCell className="whitespace-normal max-lg:hidden">{formatWhen(endOf(run), now)}</TableCell>
              <TableCell>
                <RunStatus status={run.status} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
