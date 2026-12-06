import { type ChartSeries, TimeChart } from "@/components/charts/time-chart";
import type { LedgerRow } from "@/lib/types";

/** The small chart on a strategy card: return since the start, against buy-and-hold. */
export function ReturnChart({
  ledger,
  initialCash,
}: {
  ledger: LedgerRow[];
  initialCash: number;
}) {
  const series: ChartSeries[] = [
    {
      name: "模擬帳戶",
      kind: "line",
      color: "strategy",
      style: "percent",
      data: ledger.map((row) => ({
        time: row.date,
        value: row.equity / initialCash - 1,
      })),
    },
    {
      name: "一直持有",
      kind: "line",
      color: "benchmark",
      style: "percent",
      dashed: true,
      data: ledger.map((row) => ({
        time: row.date,
        value: row.buyAndHoldEquity / initialCash - 1,
      })),
    },
  ];
  return <TimeChart series={series} height={240} />;
}
