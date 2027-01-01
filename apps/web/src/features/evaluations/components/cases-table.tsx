import {
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Select,
  SelectContent,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { EvalCase } from "@szumworks/shared/schemas/evaluation";
import { CaseSet, CaseState } from "@szumworks/shared/types/evaluation";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { ConfirmButton } from "~/components/ui/confirm-button";

import { CASE_VARIANTS } from "../constants/labels";

type CasesTableProps = {
  cases: Array<EvalCase>;
  onSetChange(id: string, set: CaseSet): void;
  onRemove(id: string): void;
};

export function CasesTable({ cases, onSetChange, onRemove }: CasesTableProps) {
  const { t } = useTranslation(["evaluations", "common"]);

  if (cases.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("noCases")}</EmptyTitle>
          <EmptyDescription>{t("noCasesHint")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link to="/runs">{t("toRuns")}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("case")}</TableHead>
          <TableHead>{t("set")}</TableHead>
          <TableHead>{t("state")}</TableHead>
          <TableHead className="text-right">{t("tests")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {cases.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="min-w-64 whitespace-normal">
              <Link className="text-primary-text wrap-anywhere" params={{ runId: item.runId }} to="/runs/$runId">
                {item.task.title}
              </Link>
              <div className="text-mute">{item.projectName}</div>
            </TableCell>
            <TableCell>
              <Select
                aria-label={t("setOf", { title: item.task.title })}
                onValueChange={(value) => onSetChange(item.id, value as CaseSet)}
                value={item.set}
              >
                <SelectContent>
                  {Object.values(CaseSet).map((set) => (
                    <SelectItem key={set} value={set}>
                      {t(`sets.${set}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell className="whitespace-normal">
              <Badge variant={CASE_VARIANTS[item.state]}>{t(`caseStates.${item.state}`)}</Badge>
              {item.state === CaseState.BLIND || item.state === CaseState.BROKEN ? (
                <div className="text-mute max-w-64">{t(`stateHints.${item.state}`)}</div>
              ) : null}
              {item.stateDetail ? (
                <details className="max-w-64">
                  <summary className="text-small cursor-pointer">{t("common:failed")}</summary>
                  <pre className="text-body-xs max-h-48 overflow-auto font-mono whitespace-pre-wrap">
                    {item.stateDetail}
                  </pre>
                </details>
              ) : null}
            </TableCell>
            <TableCell className="text-right">{item.tests.length}</TableCell>
            <TableCell className="text-right">
              <ConfirmButton
                description={t("removeCaseHint")}
                label={t("removeCase")}
                onConfirm={() => onRemove(item.id)}
                title={t("removeCaseTitle", { title: item.task.title })}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
