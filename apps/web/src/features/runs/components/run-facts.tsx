import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Run } from "@szumworks/shared/schemas/run";
import { RunStatus } from "@szumworks/shared/types/run";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { formatDuration, formatUsd } from "~/utils/format";
import { isChange } from "../utils/run-view";
import { PullRequestLink } from "./next-step";

type FactProps = {
  label: string;
  children: React.ReactNode;
};

function Fact({ label, children }: FactProps) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-mute">{label}</dt>
      <dd className="text-body-sm wrap-anywhere">{children}</dd>
    </div>
  );
}

type RunFactsProps = {
  run: Run;
};

/** What the run is about, when it started and what it has cost. */
export function RunFacts({ run }: RunFactsProps) {
  const { t } = useTranslation("runs");

  return (
    <dl className="grid grid-cols-2 gap-4 sm:flex sm:flex-wrap sm:gap-x-10">
      <Fact label={t("project")}>
        <Link className="text-primary-text" params={{ projectId: run.projectId }} to="/projects/$projectId">
          {run.projectName}
        </Link>
        {run.modulePath === null ? null : `, ${run.modulePath}`}
      </Fact>
      {run.task.parentId ? (
        <Fact label={t("feature")}>
          <Link className="text-primary-text" search={{ task: run.task.parentId }} to="/tasks">
            {t("openFeature")}
          </Link>
        </Fact>
      ) : null}
      {run.modulePaths.length > 1 ? (
        <Fact label={t("moduleOrder")}>
          <ol className="list-inside list-decimal">
            {run.modulePaths.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ol>
        </Fact>
      ) : null}
      <Fact label={t("startedAt")}>{formatDateTime(run.createdAt, "short")}</Fact>
      <Fact label={t("workTime")}>{formatDuration(run.durationMs)}</Fact>
      <Fact label={t("cost")}>{formatUsd(run.costUsd)}</Fact>
      {isChange(run) ? (
        <Fact label={t("branch")}>
          <code className="text-code">{run.branch}</code>
        </Fact>
      ) : null}
      {run.prUrl && run.status !== RunStatus.PUBLISHED ? (
        <Fact label={t("pullRequestLabel")}>
          <PullRequestLink url={run.prUrl} />
        </Fact>
      ) : null}
    </dl>
  );
}
