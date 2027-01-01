import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import type { Variant } from "@szumworks/shared/schemas/evaluation";
import { useTranslation } from "react-i18next";

import { ConfigChanges } from "~/components/config-changes";
import { formatDuration, formatNumber, formatPercent, formatUsd } from "~/components/format";

type VariantResultsProps = {
  variants: Array<Variant>;
};

/** Every variant beside the team as it was, on the same cases. */
export function VariantResults({ variants }: VariantResultsProps) {
  const { t } = useTranslation(["evaluations", "statistics"]);

  return (
    <div className="flex flex-col gap-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("variant")}</TableHead>
            <TableHead className="text-right">{t("success")}</TableHead>
            <TableHead className="text-right">{t("cost")}</TableHead>
            <TableHead className="text-right">{t("time")}</TableHead>
            <TableHead className="text-right">{t("rounds")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {variants.map(({ changes, result }, index) => (
            <TableRow key={JSON.stringify(changes)}>
              <TableCell className="min-w-56 whitespace-normal">
                <div className="font-medium">{index + 1}</div>
                {changes.length > 0 ? <ConfigChanges changes={changes} /> : <div>{t("current")}</div>}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {result.counted === 0
                  ? "–"
                  : t("successOf", {
                      counted: result.counted,
                      passed: result.passed,
                      percent: formatPercent(result.passed / result.counted)
                    })}
              </TableCell>
              <TableCell className="text-right">{result.costUsd === null ? "–" : formatUsd(result.costUsd)}</TableCell>
              <TableCell className="text-right">
                {result.durationMs === null ? "–" : formatDuration(result.durationMs)}
              </TableCell>
              <TableCell className="text-right">{result.rounds === null ? "–" : formatNumber(result.rounds)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-mute">
        {t("means")} {t("statistics:estimate")}
      </p>
    </div>
  );
}
