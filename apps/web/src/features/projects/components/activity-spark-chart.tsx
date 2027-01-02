import { ChartContainer } from "@szum-tech/design-system";
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import -- this module is what activity-spark.tsx loads lazily
import { Bar, BarChart, YAxis } from "recharts";

import { SERIES, SERIES_COLORS } from "../constants/activity";
import type { WeekRow } from "../utils/activity";

type ActivitySparkChartProps = {
  rows: Array<WeekRow>;
  /** The height of a full bar. */
  max: number;
};

export default function ActivitySparkChart({ rows, max }: ActivitySparkChartProps) {
  return (
    <ChartContainer className="aspect-auto h-full w-full" config={{}} initialDimension={{ height: 40, width: 224 }}>
      <BarChart barCategoryGap={3} data={rows} margin={{ bottom: 0, left: 0, right: 0, top: 0 }}>
        <YAxis domain={[0, max]} hide />
        {SERIES.map((series) => (
          <Bar
            dataKey={series}
            fill={SERIES_COLORS[series].color}
            isAnimationActive={false}
            key={series}
            stackId="week"
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
