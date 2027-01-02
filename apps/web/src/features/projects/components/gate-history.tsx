import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { GateRunSummary } from "@szumworks/shared/schemas/project";
import { GateStatus } from "@szumworks/shared/types/project";
import { CircleCheckIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { formatDuration } from "~/utils/format";

function Result({ status, failedCommand }: Pick<GateRunSummary, "status" | "failedCommand">) {
  const { t } = useTranslation("projects");

  if (status === GateStatus.PASSED) {
    return (
      <span className="flex items-center gap-2">
        <CircleCheckIcon aria-hidden="true" className="text-success size-4 shrink-0" />
        {t("gate.history.passed")}
      </span>
    );
  }
  if (status === GateStatus.INTERRUPTED) {
    return (
      <span className="flex items-center gap-2">
        <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-4 shrink-0" />
        {t("gate.history.interrupted")}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <CircleXIcon aria-hidden="true" className="text-error size-4 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {failedCommand ? (
          <Trans
            components={{ command: <code className="text-code" /> }}
            i18nKey="gate.history.commandFailed"
            t={t}
            values={{ command: failedCommand }}
          />
        ) : (
          t("gate.history.failed")
        )}
      </span>
    </span>
  );
}

/** An interrupted run may have been closed by a later start of the app, so its times say nothing. */
function duration({ status, startedAt, finishedAt }: GateRunSummary): string {
  if (status === GateStatus.INTERRUPTED || !finishedAt) return "–";
  return formatDuration(Date.parse(finishedAt) - Date.parse(startedAt));
}

type GateHistoryProps = {
  runs: Array<GateRunSummary>;
};

/** Earlier gate runs, newest first; nothing when there are none. */
export function GateHistory({ runs }: GateHistoryProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();

  if (runs.length === 0) return null;

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 className="text-heading-h4" id={id}>
        {t("gate.history.title")}
      </h2>
      <Table aria-labelledby={id}>
        <TableHeader>
          <TableRow>
            <TableHead className="ps-0">{t("gate.history.when")}</TableHead>
            <TableHead>{t("gate.history.result")}</TableHead>
            <TableHead className="max-md:hidden">{t("gate.history.commit")}</TableHead>
            <TableHead className="pe-0 text-end">{t("gate.history.duration")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => (
            <TableRow key={run.id}>
              <TableCell className="ps-0 max-md:whitespace-normal">{formatDateTime(run.startedAt, "medium")}</TableCell>
              <TableCell className="whitespace-normal">
                <Result failedCommand={run.failedCommand} status={run.status} />
              </TableCell>
              <TableCell className="max-md:hidden">
                <code className="text-code text-muted-foreground">{run.commit.slice(0, 7)}</code>
              </TableCell>
              <TableCell className="pe-0 text-end tabular-nums">{duration(run)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
