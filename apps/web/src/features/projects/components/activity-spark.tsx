import { Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatNumber } from "~/utils/format";
import { SERIES, SERIES_COLORS } from "../constants/activity";
import { totals, type WeekRow } from "../utils/activity";

/** The chart library is heavy, so it comes only when a chart is drawn. */
const LazyChart = React.lazy(() => import("./activity-spark-chart"));

type ActivitySparkProps = {
  rows: Array<WeekRow>;
  max: number;
};

/** A project's weeks in a row of the list; what the colours mean is said on hover and focus only. */
export function ActivitySpark({ rows, max }: ActivitySparkProps) {
  const { t } = useTranslation("projects");
  const sums = totals(rows);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          aria-label={t("activity.summary", sums)}
          className="border-border h-10 w-56 max-w-full border-b"
          role="img"
          tabIndex={0}
        >
          <React.Suspense fallback={null}>
            <LazyChart max={max} rows={rows} />
          </React.Suspense>
        </div>
      </TooltipTrigger>
      <TooltipContent side="right">
        <div className="flex min-w-36 flex-col gap-1">
          <span className="font-medium">{t("activity.period")}</span>
          {SERIES.map((series) => (
            <span className="flex items-center gap-2" key={series}>
              <span aria-hidden="true" className={cn("size-2.5 rounded", SERIES_COLORS[series].swatch)} />
              {t(`activity.series.${series}`)}
              <span className="ms-auto ps-3 tabular-nums">{formatNumber(sums[series])}</span>
            </span>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
