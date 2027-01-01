import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { formatDuration, formatUsd } from "~/utils/format";

import { RunStatus } from "../components/run-status";

type RunRowProps = {
  run: RunSummary;
};

function RunRow({ run }: RunRowProps) {
  const { t } = useTranslation("runs");

  return (
    <TableRow>
      <TableCell className="min-w-64 whitespace-normal">
        <Link className="text-primary-text wrap-anywhere" params={{ runId: run.id }} to="/runs/$runId">
          {run.task.title}
        </Link>
        <div className="text-mute">{run.projectName}</div>
      </TableCell>
      <TableCell>
        <RunStatus status={run.status} />
      </TableCell>
      <TableCell>
        {run.currentStep ? t(`steps.${run.currentStep.kind}`) : "–"}
        {run.currentStep?.memberName ? <div className="text-mute">{run.currentStep.memberName}</div> : null}
      </TableCell>
      <TableCell className="whitespace-nowrap">{formatDateTime(run.createdAt, "short")}</TableCell>
      <TableCell className="text-right whitespace-nowrap">{formatDuration(run.durationMs)}</TableCell>
      <TableCell className="text-right">{formatUsd(run.costUsd)}</TableCell>
    </TableRow>
  );
}

type RunsPageProps = {
  runs: Array<RunSummary>;
};

export function RunsPage({ runs }: RunsPageProps) {
  const { t } = useTranslation("runs");

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      {runs.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("none")}</EmptyTitle>
            <EmptyDescription>{t("noneHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/tasks">{t("toTasks")}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("task")}</TableHead>
              <TableHead>{t("state")}</TableHead>
              <TableHead>{t("step")}</TableHead>
              <TableHead>{t("startedAt")}</TableHead>
              <TableHead className="text-right">{t("workTime")}</TableHead>
              <TableHead className="text-right">{t("cost")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map((run) => (
              <RunRow key={run.id} run={run} />
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
