import { type ChartSeries, TimeChart } from "@/components/charts/time-chart";
import type { SignalPoint } from "@/lib/metrics";

/** Upper pane: closing price with an arrow on each hit. Lower pane: the volume ratio against the threshold. */
export function SignalChart({
  signals,
  multiple,
}: {
  signals: SignalPoint[];
  /** The threshold line, for example 2. */
  multiple: number;
}) {
  const series: ChartSeries[] = [
    {
      name: "收盤價",
      kind: "line",
      color: "strategy",
      style: "price",
      data: signals.map((day) => ({ time: day.date, value: day.close })),
      markers: signals
        .filter((day) => day.hit)
        .map((day) => ({
          time: day.date,
          text: "",
          color: "signal",
          side: "above",
        })),
    },
    {
      name: "成交量倍數",
      kind: "histogram",
      color: "muted",
      style: "ratio",
      pane: 1,
      data: signals.flatMap((day) =>
        day.ratio === null
          ? []
          : [
              {
                time: day.date,
                value: day.ratio,
                color: day.hit ? ("signal" as const) : ("muted" as const),
              },
            ],
      ),
      threshold: { value: multiple, label: `${multiple}× 門檻` },
    },
  ];

  return <TimeChart series={series} height={480} lowerPaneHeight={190} />;
}
