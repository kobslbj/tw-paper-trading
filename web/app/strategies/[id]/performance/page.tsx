import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MAX_BARS, TradeBars } from "@/components/charts/trade-bars";
import { MetricList, MetricRow } from "@/components/metric-list";
import { MonthHeatmap } from "@/components/month-heatmap";
import { EmptyState, Panel } from "@/components/panel";
import { Stat, StatRow, TONE_CLASS } from "@/components/stat";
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
  formatDecimal,
  formatMoney,
  formatPercent,
  formatPrice,
  formatSignedMoney,
  formatWhole,
  toneOf,
} from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import { loadData } from "@/lib/load";
import { summarize } from "@/lib/metrics";
import {
  byYear,
  MIN_DAYS_TO_ANNUALIZE,
  monthlyReturns,
  riskStats,
  roundTrips,
  tradeStats,
} from "@/lib/performance";
import { findStrategy } from "@/lib/strategies";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "績效" };

type Props = { params: Promise<{ id: string }> };

// See the note in ../layout.tsx: the whole page depends on the address.
export const instant = false;

const unsigned = (rate: number, digits = 1) =>
  formatPercent(rate, digits).replace("+", "");
const decimal = (value: number | null) =>
  value === null ? null : formatDecimal(value);
const percent = (value: number | null) =>
  value === null ? null : formatPercent(value);

export default async function PerformancePage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const { ledger } = loadData(strategy);
  const { initialCash, startDate } = strategy.rule;
  const summary = summarize(ledger, initialCash);
  const risk = riskStats(ledger, initialCash);

  if (summary === null || risk === null) {
    return (
      <Panel title="績效">
        <EmptyState title="模擬帳戶還沒開始" className="h-80">
          帳戶從 {startDate} 之後的第一個交易日開始。有了第一筆紀錄，這裡會出現
          報酬、風險和每一筆交易的數字。
        </EmptyState>
      </Panel>
    );
  }

  const trips = roundTrips(ledger);
  const trades = tradeStats(trips);
  const months = monthlyReturns(ledger, initialCash);
  const newestTrips = [...trips].reverse();
  const waiting = `滿 ${MIN_DAYS_TO_ANNUALIZE} 個交易日後計算`;
  const yearlyNote = risk.annualizedReturn === null ? waiting : undefined;
  const { backtest } = strategy;

  return (
    <>
      <StatRow>
        <Stat
          label="年化報酬"
          explain={GLOSSARY.annualizedReturn}
          value={percent(risk.annualizedReturn)}
          tone={toneOf(risk.annualizedReturn ?? 0)}
          note={yearlyNote ?? `${risk.days} 個交易日換算`}
        />
        <Stat
          label="年化波動"
          explain={GLOSSARY.annualizedVolatility}
          value={
            risk.annualizedVolatility === null
              ? null
              : unsigned(risk.annualizedVolatility)
          }
          note={yearlyNote ?? "每日報酬的標準差"}
        />
        <Stat
          label="Sharpe ratio"
          explain={GLOSSARY.sharpe}
          value={decimal(risk.sharpe)}
          note={yearlyNote ?? `回測 ${formatDecimal(backtest.sharpe)}`}
        />
        <Stat
          label="最大 drawdown"
          explain={GLOSSARY.maxDrawdown}
          value={formatPercent(risk.maxDrawdown)}
          tone={toneOf(risk.maxDrawdown)}
          note={`最長 ${risk.longestDrawdownDays} 個交易日沒創新高`}
        />
        <Stat
          label="勝率"
          explain={GLOSSARY.winRate}
          value={trades.winRate === null ? null : unsigned(trades.winRate, 0)}
          note={
            trades.closed > 0
              ? `${trades.closed} 筆裡贏 ${trades.wins} 筆`
              : "還沒有賣出過"
          }
        />
        <Stat
          label="Profit factor"
          explain={GLOSSARY.profitFactor}
          value={decimal(trades.profitFactor)}
          note={
            trades.profitFactor === null
              ? "要有虧損的交易才算"
              : "賺的總額 ÷ 賠的總額"
          }
        />
      </StatRow>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Panel title="每一筆交易的損益" aside="已扣手續費和稅">
          {trips.length === 0 ? (
            <EmptyState title="還沒有買進過" className="h-72">
              第一次買進之後，這裡會多一根長條。
            </EmptyState>
          ) : (
            <>
              <TradeBars trips={trips} />
              <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
                一次買進到賣出算一筆。長條下方是賣出的日期，虛線的那一根還沒賣出。
                {trips.length > MAX_BARS && `只畫最近 ${MAX_BARS} 筆。`}
              </p>
            </>
          )}
        </Panel>

        <Panel title="實際和回測" aside={`回測：${backtest.period}`}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead />
                <TableHead className="text-right">實際</TableHead>
                <TableHead className="text-right">回測</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>年化報酬</TableCell>
                <TableCell className="num text-right">
                  {percent(risk.annualizedReturn) ?? "—"}
                </TableCell>
                <TableCell className="num text-right text-muted-foreground">
                  {formatPercent(backtest.annualizedReturn, 1)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Sharpe ratio</TableCell>
                <TableCell className="num text-right">
                  {decimal(risk.sharpe) ?? "—"}
                </TableCell>
                <TableCell className="num text-right text-muted-foreground">
                  {formatDecimal(backtest.sharpe)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>最大 drawdown</TableCell>
                <TableCell className="num text-right">
                  {formatPercent(risk.maxDrawdown)}
                </TableCell>
                <TableCell className="num text-right text-muted-foreground">
                  {formatPercent(backtest.maxDrawdown, 1)}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            回測有十一年，實際只有 {risk.days}{" "}
            個交易日。紀錄越短，實際的數字越容易只是運氣，所以差很多不代表規則變了。
          </p>
        </Panel>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Panel title="報酬">
          <MetricList>
            <MetricRow
              label="累計損益"
              value={formatSignedMoney(summary.equity - initialCash)}
              tone={toneOf(summary.equity - initialCash)}
            />
            <MetricRow
              label="累計報酬"
              value={formatPercent(summary.totalReturn)}
              tone={toneOf(summary.totalReturn)}
            />
            <MetricRow
              label="年化報酬"
              explain={GLOSSARY.annualizedReturn}
              value={percent(risk.annualizedReturn)}
              tone={toneOf(risk.annualizedReturn ?? 0)}
            />
            <MetricRow
              label="最好的一天"
              value={formatPercent(risk.bestDay)}
              tone={toneOf(risk.bestDay)}
            />
            <MetricRow
              label="最差的一天"
              value={formatPercent(risk.worstDay)}
              tone={toneOf(risk.worstDay)}
            />
          </MetricList>
        </Panel>

        <Panel title="風險">
          <MetricList>
            <MetricRow
              label="Sharpe ratio"
              explain={GLOSSARY.sharpe}
              value={decimal(risk.sharpe)}
            />
            <MetricRow
              label="Sortino ratio"
              explain={GLOSSARY.sortino}
              value={decimal(risk.sortino)}
            />
            <MetricRow
              label="Calmar ratio"
              explain={GLOSSARY.calmar}
              value={decimal(risk.calmar)}
            />
            <MetricRow
              label="最大 drawdown"
              explain={GLOSSARY.maxDrawdown}
              value={formatPercent(risk.maxDrawdown)}
              tone={toneOf(risk.maxDrawdown)}
            />
            <MetricRow
              label="最長沒創新高"
              explain={GLOSSARY.longestDrawdown}
              value={`${formatWhole(risk.longestDrawdownDays)} 天`}
            />
          </MetricList>
        </Panel>

        <Panel title="交易品質">
          <MetricList>
            <MetricRow
              label="平均獲利"
              value={
                trades.averageWin === null
                  ? null
                  : formatSignedMoney(trades.averageWin)
              }
              tone="up"
            />
            <MetricRow
              label="平均虧損"
              value={
                trades.averageLoss === null
                  ? null
                  : formatSignedMoney(trades.averageLoss)
              }
              tone="down"
            />
            <MetricRow
              label="賺賠比"
              explain={GLOSSARY.winLossRatio}
              value={decimal(trades.winLossRatio)}
            />
            <MetricRow
              label="期望值"
              explain={GLOSSARY.expectancy}
              value={
                trades.expectancy === null
                  ? null
                  : formatSignedMoney(trades.expectancy)
              }
              tone={toneOf(trades.expectancy ?? 0)}
            />
            <MetricRow
              label="平均持有"
              value={
                trades.averageDays === null
                  ? null
                  : `${trades.averageDays.toFixed(1)} 天`
              }
            />
          </MetricList>
        </Panel>

        <Panel title="成本和時間">
          <MetricList>
            <MetricRow
              label="手續費和稅"
              explain={GLOSSARY.costs}
              value={formatMoney(risk.totalCosts)}
            />
            <MetricRow
              label="佔起始資金"
              value={unsigned(risk.totalCosts / initialCash, 2)}
            />
            <MetricRow
              label="收到的股利"
              explain={GLOSSARY.dividends}
              value={formatMoney(summary.dividends)}
            />
            <MetricRow label="買賣次數" value={formatWhole(summary.trades)} />
            <MetricRow
              label="持有天數比例"
              explain={GLOSSARY.exposure}
              value={unsigned(risk.exposure)}
            />
            <MetricRow label="紀錄天數" value={formatWhole(risk.days)} />
          </MetricList>
        </Panel>
      </div>

      <Panel title="每月報酬" aside="顏色越深，漲跌越大">
        <MonthHeatmap
          account={byYear(
            months.map((m) => ({ month: m.month, value: m.account })),
          )}
          buyAndHold={byYear(
            months.map((m) => ({ month: m.month, value: m.buyAndHold })),
          )}
        />
      </Panel>

      <Panel
        title="交易明細"
        aside={<span className="num">{trips.length} 筆，最新的在上面</span>}
      >
        {newestTrips.length === 0 ? (
          <EmptyState title="還沒有買進過">
            第一次買進之後，這裡會列出每一筆交易。
          </EmptyState>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>買進</TableHead>
                <TableHead>賣出</TableHead>
                <TableHead className="text-right">買價</TableHead>
                <TableHead className="text-right">賣價</TableHead>
                <TableHead className="text-right">股數</TableHead>
                <TableHead className="text-right">天數</TableHead>
                <TableHead className="text-right">損益</TableHead>
                <TableHead className="text-right">報酬</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="num">
              {newestTrips.map((trip) => (
                <TableRow key={trip.entryDate}>
                  <TableCell>{trip.entryDate}</TableCell>
                  <TableCell>
                    {trip.exitDate ?? <Badge variant="secondary">持有中</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatPrice(trip.entryPrice)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right",
                      trip.exitDate === null && "text-muted-foreground",
                    )}
                  >
                    {formatPrice(trip.exitPrice)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatWhole(trip.shares)}
                  </TableCell>
                  <TableCell className="text-right">{trip.days}</TableCell>
                  <TableCell
                    className={cn("text-right", TONE_CLASS[toneOf(trip.pnl)])}
                  >
                    {formatSignedMoney(trip.pnl)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Tinted value={trip.returnRate} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <p className="text-xs leading-relaxed text-muted-foreground">
        年化數字用一年 252 個交易日換算，Sharpe ratio 的無風險利率以 0
        計。持有中的那一筆用最近的收盤價估算，還沒扣賣出的手續費和稅。
      </p>
    </>
  );
}

/** A percentage on a faint red or green chip, so a column reads like a heat map. */
function Tinted({ value }: { value: number }) {
  const tone = toneOf(value);
  return (
    <span
      className={cn(
        "inline-block min-w-[4.75rem] rounded-md px-2 py-0.5 text-right",
        tone === "up" && "bg-up/12 text-up",
        tone === "down" && "bg-down/12 text-down",
        tone === "flat" && "bg-foreground/6",
      )}
    >
      {formatPercent(value)}
    </span>
  );
}
