import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { Link } from "@tanstack/react-router";
import { SearchXIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SelectField } from "~/components/ui/select-field";
import { formatDuration, formatUsd } from "~/utils/format";
import { RunStatus } from "./run-status";

/** A select cannot hold an empty value. */
const ALL = "all";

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

type RunTableProps = {
  runs: Array<RunSummary>;
};

function RunTable({ runs }: RunTableProps) {
  const { t } = useTranslation("runs");

  return (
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
  );
}

type RunListProps = {
  /** The runs of the chosen project, or of all of them. */
  runs: Array<RunSummary>;
  projects: Array<Project>;
  projectId: string | undefined;
  onProjectChange(projectId: string | undefined): void;
};

export function RunList({ runs, projects, projectId, onProjectChange }: RunListProps) {
  const { t } = useTranslation(["runs", "common"]);

  if (runs.length === 0 && projectId === undefined) {
    return (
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
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label={t("common:project")}
          onValueChange={(value) => onProjectChange(value === ALL ? undefined : value)}
          options={[
            { label: t("common:all"), value: ALL },
            ...projects.map((item) => ({ label: item.name, value: item.id }))
          ]}
          value={projectId ?? ALL}
        />
      </div>
      {runs.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>{t("noneOfProject")}</EmptyTitle>
            <EmptyDescription>{t("noneOfProjectHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => onProjectChange(undefined)} variant="outline">
              {t("showAll")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <RunTable runs={runs} />
      )}
    </>
  );
}
