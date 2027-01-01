import {
  Badge,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Progress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Evaluation } from "@szumworks/shared/schemas/evaluation";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { formatUsd } from "~/utils/format";

import { EVALUATION_VARIANTS } from "../constants/labels";

type EvaluationsTableProps = {
  evaluations: Array<Evaluation>;
};

export function EvaluationsTable({ evaluations }: EvaluationsTableProps) {
  const { t } = useTranslation(["evaluations", "common"]);

  if (evaluations.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("none")}</EmptyTitle>
          <EmptyDescription>{t("noneHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("date")}</TableHead>
          <TableHead>{t("common:project")}</TableHead>
          <TableHead>{t("set")}</TableHead>
          <TableHead>{t("progress")}</TableHead>
          <TableHead className="text-right">{t("spent")}</TableHead>
          <TableHead>{t("state")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {evaluations.map((item) => {
          const progress = t("progressOf", { done: item.done, total: item.total });
          return (
            <TableRow key={item.id}>
              <TableCell className="whitespace-nowrap">
                <Link className="text-primary-text" params={{ evaluationId: item.id }} to="/evaluations/$evaluationId">
                  {formatDateTime(item.createdAt, "short")}
                </Link>
              </TableCell>
              <TableCell>{item.projectName}</TableCell>
              <TableCell>{t(`sets.${item.set}`)}</TableCell>
              <TableCell className="min-w-40">
                <Progress aria-label={progress} value={(100 * item.done) / Math.max(item.total, 1)} />
                <div className="text-mute">{progress}</div>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {t("spentOf", { budget: formatUsd(item.budgetUsd), spent: formatUsd(item.spentUsd) })}
              </TableCell>
              <TableCell>
                <Badge variant={EVALUATION_VARIANTS[item.status]}>{t(`status.${item.status}`)}</Badge>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
