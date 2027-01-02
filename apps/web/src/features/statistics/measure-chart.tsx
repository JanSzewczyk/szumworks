import { ChartContainer } from "@szum-tech/design-system";
// react-doctor-disable-next-line react-doctor/prefer-dynamic-import -- this module is what views.tsx loads lazily
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

/** Height of one bar with the space around it. */
const ROW = 36;

type MeasureChartProps = {
  /** What the bars measure, as the name of the chart. */
  label: string;
  rows: Array<{ name: string; value: number }>;
  format(value: number): string;
};

/** One measure compared across names. The table below carries the same numbers and the runs behind them. */
export default function MeasureChart({ label, rows, format }: MeasureChartProps) {
  if (rows.length === 0) return null;
  return (
    <ChartContainer
      aria-label={label}
      className="aspect-auto w-full"
      config={{ value: { color: "var(--chart-1)", label } }}
      role="img"
      /* szum-ds-ignore no-inline-style -- the height grows with the number of bars */
      style={{ height: rows.length * ROW }}
    >
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 64 }}>
        <XAxis domain={[0, "dataMax"]} hide type="number" />
        <YAxis axisLine={false} dataKey="name" tickLine={false} type="category" width={132} />
        <Bar barSize={16} dataKey="value" fill="var(--color-value)" isAnimationActive={false} radius={[0, 4, 4, 0]}>
          <LabelList
            className="fill-foreground"
            dataKey="value"
            formatter={(value) => format(Number(value))}
            position="right"
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
