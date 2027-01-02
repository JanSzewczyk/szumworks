import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@szum-tech/design-system";
import { formatShortDay } from "@szumworks/shared/i18n/language";
import { useTranslation } from "react-i18next";
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import -- this module is what project-overview.tsx loads lazily
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { SERIES, SERIES_COLORS } from "../constants/activity";
import type { WeekRow } from "../utils/activity";

type ActivityChartProps = {
  rows: Array<WeekRow>;
};

export default function ActivityChart({ rows }: ActivityChartProps) {
  const { t } = useTranslation("projects");
  const config: ChartConfig = Object.fromEntries(
    SERIES.map((series) => [series, { color: SERIES_COLORS[series].color, label: t(`activity.series.${series}`) }])
  );

  return (
    <ChartContainer className="aspect-auto h-52 w-full" config={config}>
      <BarChart accessibilityLayer data={rows} margin={{ bottom: 0, left: 0, right: 0, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="start"
          interval="preserveStartEnd"
          tickFormatter={formatShortDay}
          tickLine={false}
        />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} width={32} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => t("activity.weekOf", { date: formatShortDay(payload[0]?.payload.start) })}
            />
          }
        />
        {SERIES.map((series) => (
          <Bar
            dataKey={series}
            fill={`var(--color-${series})`}
            isAnimationActive={false}
            key={series}
            maxBarSize={24}
            stackId="week"
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
