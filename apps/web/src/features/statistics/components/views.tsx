import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { ConfigStep, Results, Statistics } from "@szumworks/shared/schemas/statistics";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfigChanges } from "~/components/ui/config-changes";
import { flowName } from "~/utils/flow-name";
import { formatDuration, formatNumber, formatUsd } from "~/utils/format";
import { changeClassName, reasonName } from "../constants/labels";
import { Counted, MeanValue, ShareValue } from "./counted-runs";

/** The chart library is heavy, so it comes only when a chart is drawn. */
const LazyChart = React.lazy(() => import("./measure-chart"));

function MeasureChart(props: React.ComponentProps<typeof LazyChart>) {
  return (
    <React.Suspense fallback={<Skeleton className="h-16 w-full" />}>
      <LazyChart {...props} />
    </React.Suspense>
  );
}

type ViewProps = {
  statistics: Statistics;
};

type MeasureTableProps = {
  headers: Array<string>;
  rows: Array<{ key: string; cells: Array<React.ReactNode> }>;
};

/** The first column names the row; the rest are numbers. */
function MeasureTable({ headers, rows }: MeasureTableProps) {
  const { t } = useTranslation("statistics");

  if (rows.length === 0) return <p className="text-mute">{t("nothing")}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {headers.map((header) => (
            <TableHead key={header}>{header}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ key, cells }) => (
          <TableRow key={key}>
            {headers.map((header, index) => (
              <TableCell className={index === 0 ? "min-w-40 whitespace-normal" : undefined} key={header}>
                {cells[index]}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function memberName({ model, name }: { name: string; model: string | null }): string {
  return model ? `${name} · ${model}` : name;
}

export function FixesView({ statistics: { fixes } }: ViewProps) {
  const { t } = useTranslation("statistics");

  return (
    <>
      <MeasureChart
        format={formatNumber}
        label={t("roundsPerChange")}
        rows={fixes.flatMap((row) =>
          row.rounds.value === null ? [] : [{ name: memberName(row), value: row.rounds.value }]
        )}
      />
      <MeasureTable
        headers={[t("member"), t("roundsPerChange"), t("notes"), t("fixed")]}
        rows={fixes.map((row) => ({
          cells: [
            memberName(row),
            <MeanValue format={formatNumber} key="rounds" mean={row.rounds} />,
            <MeanValue format={formatNumber} key="notes" mean={row.notes} />,
            <ShareValue key="fixed" share={row.fixed} />
          ],
          key: `${row.memberId}:${row.model}`
        }))}
      />
    </>
  );
}

export function FlowsView({ statistics: { flows } }: ViewProps) {
  const { t } = useTranslation("statistics");

  return (
    <>
      <MeasureChart
        format={formatUsd}
        label={t("costPerChange")}
        rows={flows.flatMap((row) =>
          row.costUsd.value === null ? [] : [{ name: flowName(row.flow), value: row.costUsd.value }]
        )}
      />
      <MeasureTable
        headers={[t("filters.flow"), t("costPerChange"), t("timePerChange"), t("approved")]}
        rows={flows.map((row) => ({
          cells: [
            flowName(row.flow),
            <MeanValue format={formatUsd} key="cost" mean={row.costUsd} />,
            <MeanValue format={formatDuration} key="time" mean={row.durationMs} />,
            <ShareValue key="approved" share={row.approved} />
          ],
          key: row.flow
        }))}
      />
    </>
  );
}

export function StopsView({ statistics: { stops } }: ViewProps) {
  const { t } = useTranslation(["statistics", "runs"]);

  return (
    <>
      <MeasureChart
        format={formatNumber}
        label={t("runsCount")}
        rows={stops.map((row) => ({
          name: `${t(`runs:steps.${row.kind}`)}: ${reasonName(row.reason)}`,
          value: row.runs.length
        }))}
      />
      <MeasureTable
        headers={[t("step"), t("reason"), t("runsCount")]}
        rows={stops.map((row) => ({
          cells: [
            t(`runs:steps.${row.kind}`),
            reasonName(row.reason),
            <Counted ids={row.runs} key="runs">
              {formatNumber(row.runs.length)}
            </Counted>
          ],
          key: `${row.kind}:${row.reason}`
        }))}
      />
    </>
  );
}

function resultCells(results: Results): Array<React.ReactNode> {
  return [
    <ShareValue key="approved" share={results.approved} />,
    <ShareValue key="withoutFixes" share={results.withoutFixes} />,
    <MeanValue format={formatNumber} key="rounds" mean={results.rounds} />,
    <MeanValue format={formatUsd} key="cost" mean={results.costUsd} />
  ];
}

function ConfigCard({ step }: { step: ConfigStep }) {
  const { t } = useTranslation("statistics");
  const before = resultCells(step.before);
  const after = resultCells(step.after);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>
            {step.projectName}, {flowName(step.flow)}
          </h2>
        </CardTitle>
        <CardDescription>{formatDateTime(step.at, "medium")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ConfigChanges changes={step.changes} />
        <MeasureTable
          headers={[t("measure"), t("before"), t("after")]}
          rows={[t("approved"), t("withoutFixes"), t("roundsPerChange"), t("cost")].map((label, index) => ({
            cells: [label, before[index], after[index]],
            key: label
          }))}
        />
      </CardContent>
    </Card>
  );
}

export function ConfigsView({ statistics: { configs } }: ViewProps) {
  const { t } = useTranslation("statistics");

  if (configs.length === 0) return <p className="text-mute">{t("nothing")}</p>;
  return configs.map((step) => <ConfigCard key={`${step.configVersionId}:${step.flow}:${step.at}`} step={step} />);
}

export function ReviewersView({ statistics: { reviewers } }: ViewProps) {
  const { t } = useTranslation("statistics");

  return (
    <MeasureTable
      headers={[t("member"), t("overruled")]}
      rows={reviewers.map((row) => ({
        cells: [memberName(row), <ShareValue key="overruled" share={row.overruled} />],
        key: `${row.memberId}:${row.model}`
      }))}
    />
  );
}

export function AttentionView({ statistics: { attention } }: ViewProps) {
  const { t } = useTranslation(["statistics", "common"]);

  return (
    <MeasureTable
      headers={[t("common:project"), t("changeClass"), t("withoutFixes"), t("reviewTime"), t("waitingTime")]}
      rows={attention.map((row) => ({
        cells: [
          row.projectName,
          changeClassName(row.changeClass),
          <ShareValue key="withoutFixes" share={row.withoutFixes} />,
          <MeanValue format={formatDuration} key="review" mean={row.reviewMs} />,
          <MeanValue format={formatDuration} key="waiting" mean={row.waitingMs} />
        ],
        key: `${row.projectId}:${row.changeClass}`
      }))}
    />
  );
}

export function QualityView({ statistics: { quality } }: ViewProps) {
  const { t } = useTranslation(["statistics", "common"]);

  return (
    <MeasureTable
      headers={[t("common:project"), t("changeClass"), t("bugs"), t("reverted"), t("ciFailed")]}
      rows={quality.map((row) => ({
        cells: [
          row.projectName,
          changeClassName(row.changeClass),
          <ShareValue key="bugs" share={row.bugs} />,
          <ShareValue key="reverted" share={row.reverted} />,
          <ShareValue key="ci" share={row.ciFailed} />
        ],
        key: `${row.projectId}:${row.changeClass}`
      }))}
    />
  );
}
