import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackToOverview } from "@/components/back-to-overview";
import { type ChartSeries, TimeChart } from "@/components/charts/time-chart";
import { MetricList, MetricRow } from "@/components/metric-list";
import { Panel } from "@/components/panel";
import { Stat, StatRow } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BACKTESTS,
  type BacktestStats,
  findBacktest,
  loadBacktest,
} from "@/lib/backtests";
import {
  formatDecimal,
  formatMoney,
  formatPercent,
  formatPrice,
  formatSignedMoney,
  formatWhole,
  toneOf,
} from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import { drawdowns } from "@/lib/metrics";

type Props = { params: Promise<{ id: string }> };

// The whole page depends on which backtest the address names. See the note
// in app/strategies/[id]/layout.tsx.
export const instant = false;

export function generateStaticParams() {
  return BACKTESTS.map((backtest) => ({ id: backtest.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ref = findBacktest((await params).id);
  return ref === undefined ? {} : { title: ref.name };
}

/** A share of a whole, such as a win rate: no plus sign. */
const share = (value: number) => `${(value * 100).toFixed(0)}%`;

/** One row of the comparison table. */
function CompareRow({ name, stats }: { name: string; stats: BacktestStats }) {
  return (
    <TableRow>
      <TableCell className="font-sans">{name}</TableCell>
      <TableCell className="text-right">
        {formatPercent(stats.annualizedReturn, 1)}
      </TableCell>
      <TableCell className="text-right">
        {formatDecimal(stats.sharpe)}
      </TableCell>
      <TableCell className="text-right">
        {formatPercent(stats.maxDrawdown, 1)}
      </TableCell>
      <TableCell className="text-right">
        {formatPercent(stats.totalReturn, 0)}
      </TableCell>
    </TableRow>
  );
}

export default async function BacktestPage({ params }: Props) {
  const ref = findBacktest((await params).id);
  if (ref === undefined) notFound();
  const { summary, equity, trades } = loadBacktest(ref);
  const s = summary.strategy;
  const ruleDrawdown = drawdowns(equity.map((row) => row.equity));
  const holdDrawdown = drawdowns(equity.map((row) => row.universeHoldEquity));
  const newestFirst = [...trades].reverse();

  const series: ChartSeries[] = [
    {
      name: "警報價規則",
      kind: "line",
      color: "strategy",
      style: "money",
      data: equity.map((row) => ({ time: row.date, value: row.equity })),
    },
    {
      name: "同一批公司一直持有",
      kind: "line",
      color: "signal",
      style: "money",
      dashed: true,
      data: equity.map((row) => ({
        time: row.date,
        value: row.universeHoldEquity,
      })),
    },
    {
      name: "0050 一直持有",
      kind: "line",
      color: "benchmark",
      style: "money",
      dashed: true,
      data: equity.map((row) => ({
        time: row.date,
        value: row.bench0050Equity,
      })),
    },
    {
      name: "Drawdown 警報價規則",
      kind: "area",
      color: "strategy",
      style: "percent",
      pane: 1,
      data: equity.map((row, i) => ({
        time: row.date,
        value: ruleDrawdown[i] ?? 0,
      })),
    },
    {
      name: "Drawdown 同一批公司",
      kind: "line",
      color: "signal",
      style: "percent",
      pane: 1,
      dashed: true,
      data: equity.map((row, i) => ({
        time: row.date,
        value: holdDrawdown[i] ?? 0,
      })),
    },
  ];

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <BackToOverview />
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">{summary.name}</h1>
          <Badge variant="outline">歷史回測，不是模擬帳戶</Badge>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          這一頁的數字是事後一次算出來的，沒有每天寫下決定再等結果。它用的公司名單和估值規則都是現在才訂的，所以結果會比真正執行時好看。下面的「讀這份回測之前」列出已知的問題。
        </p>
      </div>

      <p className="rounded-2xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm leading-relaxed text-signal">
        這一頁的報酬數字有誤，等待重算。回測用的還原價漏了 6 筆減資（例如長榮
        2022-09-19 被算成單日
        +109%），所以規則和「同一批公司一直持有」的報酬都不對。
      </p>

      <StatRow>
        <Stat
          label="年化報酬"
          value={formatPercent(s.annualizedReturn, 1)}
          tone={toneOf(s.annualizedReturn)}
          note={`0050 ${formatPercent(summary.bench0050.annualizedReturn, 1)}`}
        />
        <Stat
          label="Sharpe ratio"
          explain={GLOSSARY.sharpe}
          value={formatDecimal(s.sharpe)}
          note={`0050 ${formatDecimal(summary.bench0050.sharpe)}`}
        />
        <Stat
          label="最大 drawdown"
          explain={GLOSSARY.maxDrawdown}
          value={formatPercent(s.maxDrawdown, 1)}
          tone="down"
          note={`0050 ${formatPercent(summary.bench0050.maxDrawdown, 1)}`}
        />
        <Stat
          label="交易筆數"
          value={formatWhole(s.trades)}
          note={`已結束 ${s.closedTrades} 次，還持有 ${s.openPositions} 檔`}
        />
        <Stat
          label="賺錢的比例"
          value={s.winRate === null ? null : share(s.winRate)}
          note="已結束的買賣裡"
        />
        <Stat
          label="有持股的天數"
          value={share(s.shareOfDaysInvested)}
          note={`${summary.period.from} 到 ${summary.period.to}`}
        />
      </StatRow>

      <Panel
        title="資產走勢"
        aside={`起始 ${formatMoney(summary.simulation.initialCash)} 元`}
      >
        <TimeChart series={series} height={460} lowerPaneHeight={130} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="跟什麼比">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead />
                <TableHead className="text-right">年化報酬</TableHead>
                <TableHead className="text-right">Sharpe</TableHead>
                <TableHead className="text-right">最大 drawdown</TableHead>
                <TableHead className="text-right">總報酬</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="num">
              <CompareRow name="警報價規則" stats={summary.strategy} />
              <CompareRow
                name="同一批公司一直持有"
                stats={summary.universeHold}
              />
              <CompareRow name="0050 一直持有" stats={summary.bench0050} />
            </TableBody>
          </Table>
          <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            「同一批公司一直持有」是第一天把錢平均買進名單上當時有股價的{" "}
            {summary.universe.withPriceOnFirstDay}{" "}
            間公司，之後不動。它和這條規則用的是同一份名單，所以比 0050
            更能看出「挑時間買賣」有沒有幫助。三條線都把股利算進去。
          </p>
        </Panel>

        <Panel title="規則">
          <MetricList>
            <MetricRow label="買進" value={summary.rule.buy} />
            <MetricRow label="賣出" value={summary.rule.sell} />
            <MetricRow label="成交" value={summary.rule.execution} />
            <MetricRow
              label="中性價的倍數"
              value={`${summary.rule.multiples.neutralMultiple} 倍`}
            />
            <MetricRow
              label="最多同時持有"
              value={`${summary.simulation.maxPositions} 檔，每檔資產的 1/${summary.simulation.maxPositions}`}
            />
            <MetricRow
              label="手續費／賣出證交稅"
              value={`${(summary.simulation.feeRate * 100).toFixed(4)}%（最低 ${summary.simulation.minFee} 元）／${(summary.simulation.sellTaxRate * 100).toFixed(1)}%`}
            />
          </MetricList>
          <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            {summary.rule.valuation}
            。中性價＝正常化的業主盈餘 ×
            倍數，再除以股數；循環股用多年的中位數，其餘用近四季營收乘上多年平均的業主盈餘率。
          </p>
        </Panel>
      </div>

      <Panel title="讀這份回測之前">
        <ul className="flex list-disc flex-col gap-2 py-4 pr-4 pl-8 text-sm leading-relaxed">
          {summary.caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="每一筆交易"
        aside={<span className="num">{trades.length} 筆，最新的在上面</span>}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>成交日</TableHead>
              <TableHead>公司</TableHead>
              <TableHead>動作</TableHead>
              <TableHead className="text-right">成交價（還原）</TableHead>
              <TableHead className="text-right">股數</TableHead>
              <TableHead className="text-right">決定當天收盤</TableHead>
              <TableHead className="text-right">警報價</TableHead>
              <TableHead className="text-right">中性價</TableHead>
              <TableHead>估值用到的財報截止日</TableHead>
              <TableHead className="text-right">這一趟損益</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="num">
            {newestFirst.map((trade) => (
              <TableRow
                key={`${trade.tradeDate}-${trade.ticker}-${trade.action}`}
              >
                <TableCell>{trade.tradeDate}</TableCell>
                <TableCell className="font-sans">
                  {trade.ticker} {trade.name}
                </TableCell>
                <TableCell className="font-sans">
                  {trade.action === "BUY" ? "買" : "賣"}
                </TableCell>
                <TableCell className="text-right">
                  {formatPrice(trade.price)}
                </TableCell>
                <TableCell className="text-right">
                  {formatWhole(trade.shares)}
                </TableCell>
                <TableCell className="text-right">
                  {formatPrice(trade.signalClose)}
                </TableCell>
                <TableCell className="text-right">
                  {formatPrice(trade.alertPrice)}
                </TableCell>
                <TableCell className="text-right">
                  {formatPrice(trade.neutralValue)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {trade.valueAsOf}
                </TableCell>
                <TableCell
                  className={
                    trade.pnl === null
                      ? "text-right text-muted-foreground"
                      : `text-right ${trade.pnl >= 0 ? "text-up" : "text-down"}`
                  }
                >
                  {trade.pnl === null ? "—" : formatSignedMoney(trade.pnl)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
