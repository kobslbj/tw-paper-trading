import { type ChartSeries, TimeChart } from "@/components/charts/time-chart";
import { drawdowns } from "@/lib/metrics";
import type { LedgerRow } from "@/lib/types";

/** Upper pane: the two equity curves. Lower pane: how far each is below its own high. */
export function AccountChart({ ledger }: { ledger: LedgerRow[] }) {
  const accountDrawdown = drawdowns(ledger.map((row) => row.equity));
  const holdDrawdown = drawdowns(ledger.map((row) => row.buyAndHoldEquity));

  const series: ChartSeries[] = [
    {
      name: "模擬帳戶",
      kind: "line",
      color: "strategy",
      style: "money",
      data: ledger.map((row) => ({ time: row.date, value: row.equity })),
      markers: ledger.flatMap((row) =>
        row.action === null
          ? []
          : [
              {
                time: row.date,
                text: row.action === "BUY" ? "買" : "賣",
                color: "signal" as const,
                side:
                  row.action === "BUY"
                    ? ("below" as const)
                    : ("above" as const),
              },
            ],
      ),
    },
    {
      name: "一直持有",
      kind: "line",
      color: "benchmark",
      style: "money",
      dashed: true,
      data: ledger.map((row) => ({
        time: row.date,
        value: row.buyAndHoldEquity,
      })),
    },
    {
      name: "Drawdown 模擬帳戶",
      kind: "area",
      color: "strategy",
      style: "percent",
      pane: 1,
      data: ledger.map((row, i) => ({
        time: row.date,
        value: accountDrawdown[i] ?? 0,
      })),
    },
    {
      name: "Drawdown 一直持有",
      kind: "line",
      color: "benchmark",
      style: "percent",
      pane: 1,
      dashed: true,
      data: ledger.map((row, i) => ({
        time: row.date,
        value: holdDrawdown[i] ?? 0,
      })),
    },
  ];

  return <TimeChart series={series} height={460} lowerPaneHeight={130} />;
}
