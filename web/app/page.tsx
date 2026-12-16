import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ReturnChart } from "@/components/charts/return-chart";
import { Explain } from "@/components/explain";
import { EmptyState, Panel } from "@/components/panel";
import { TONE_CLASS } from "@/components/stat";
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
  formatSignedMoney,
  formatWhole,
  type Tone,
  toneOf,
} from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import type { AccountSummary } from "@/lib/metrics";
import {
  type RiskStats,
  riskStats,
  roundTrips,
  type TradeStats,
  tradeStats,
} from "@/lib/performance";
import { loadPipeline, STAGES, type Stage, stageLabel } from "@/lib/pipeline";
import type { Strategy } from "@/lib/strategies";
import type { LedgerRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function OverviewPage() {
  const entries = loadPipeline();
  const cards = entries.flatMap((entry) => {
    if (entry.account === null) return [];
    const { strategy, ledger } = entry.account;
    return [
      {
        strategy,
        ledger,
        summary: entry.paper,
        risk: riskStats(ledger, strategy.rule.initialCash),
        trades: tradeStats(roundTrips(ledger)),
      },
    ];
  });

  return (
    <>
      <div className="flex flex-col gap-2 pt-2">
        <h1 className="text-2xl leading-tight font-medium tracking-tight">
          策略驗證
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          每個策略都走同一條路：先寫下規則和失敗條件，回測只跑一次，通過的才開始每天模擬交易。沒通過的留在這裡，不回頭調參數。回測的數字只是門檻，開始模擬交易之後往前記錄的結果才算數。
        </p>
      </div>

      <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
        {STAGES.map(({ stage, label, meaning }) => (
          <li key={stage} className="flex flex-col gap-1.5 bg-card px-4 py-4">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="num text-2xl leading-tight font-medium tracking-tight">
              {entries.filter((entry) => entry.stage === stage).length}
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {meaning}
            </span>
          </li>
        ))}
      </ol>

      <Panel
        title="全部策略"
        aside={<span className="num">{entries.length} 個</span>}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>策略</TableHead>
              <TableHead>階段</TableHead>
              <TableHead className="text-right">回測年化報酬</TableHead>
              <TableHead className="text-right">
                <Explain term="比一直持有">{GLOSSARY.versusHold}</Explain>
              </TableHead>
              <TableHead className="text-right">回測 Sharpe</TableHead>
              <TableHead className="text-right">回測最大 drawdown</TableHead>
              <TableHead className="text-right">模擬交易報酬</TableHead>
              <TableHead className="text-right">模擬天數</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="max-w-[26rem] min-w-[16rem] whitespace-normal">
                  <Link
                    href={entry.href}
                    className="font-medium hover:underline"
                  >
                    {entry.name}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {entry.summary}
                  </p>
                </TableCell>
                <TableCell>
                  <StageBadge stage={entry.stage} />
                </TableCell>
                <TableCell className="num text-right">
                  {formatPercent(entry.backtest.annualizedReturn, 1)}
                  <p className="text-xs text-muted-foreground">
                    {entry.backtest.period}
                  </p>
                </TableCell>
                <TableCell
                  className={cn(
                    "num text-right",
                    TONE_CLASS[toneOf(entry.backtest.versusHold)],
                  )}
                >
                  {formatPercent(entry.backtest.versusHold, 1)}
                </TableCell>
                <TableCell className="num text-right">
                  {formatDecimal(entry.backtest.sharpe)}
                </TableCell>
                <TableCell className="num text-right">
                  {formatPercent(entry.backtest.maxDrawdown, 1)}
                </TableCell>
                <TableCell
                  className={cn(
                    "num text-right",
                    entry.paper === null
                      ? "text-muted-foreground"
                      : TONE_CLASS[toneOf(entry.paper.totalReturn)],
                  )}
                >
                  {entry.paper === null
                    ? "—"
                    : formatPercent(entry.paper.totalReturn)}
                </TableCell>
                <TableCell
                  className={cn(
                    "num text-right",
                    entry.paper === null && "text-muted-foreground",
                  )}
                >
                  {entry.paper === null ? "—" : formatWhole(entry.paper.days)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      <h2 className="mt-2 text-sm font-medium">模擬交易中</h2>
      {cards.map((card) => (
        <StrategyCard key={card.strategy.id} {...card} />
      ))}
    </>
  );
}

const STAGE_CLASS: Record<Stage, string> = {
  paper: "border-strategy/40 bg-strategy/15 text-strategy",
  passed: "border-foreground/30 text-foreground",
  failed: "text-muted-foreground",
  unjudged: "text-muted-foreground",
};

function StageBadge({ stage }: { stage: Stage }) {
  return (
    <Badge variant="outline" className={STAGE_CLASS[stage]}>
      {stageLabel(stage)}
    </Badge>
  );
}

function StrategyCard({
  strategy,
  ledger,
  summary,
  risk,
  trades,
}: {
  strategy: Strategy;
  ledger: LedgerRow[];
  summary: AccountSummary | null;
  risk: RiskStats | null;
  trades: TradeStats;
}) {
  const href = `/strategies/${strategy.id}`;
  return (
    <section className="grid overflow-hidden rounded-2xl border bg-card lg:grid-cols-[420px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 border-b p-4 lg:border-r lg:border-b-0">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg leading-tight font-medium tracking-tight">
              <Link href={href} className="hover:underline">
                {strategy.name}
              </Link>
            </h2>
            <StatusBadge summary={summary} />
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {strategy.summary}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
          <Metric
            label="目前資產"
            value={summary && formatMoney(summary.equity)}
          />
          <Metric
            label="累計報酬"
            value={summary && formatPercent(summary.totalReturn)}
            tone={summary ? toneOf(summary.totalReturn) : "flat"}
          />
          <Metric
            label="和一直持有的差距"
            value={summary && formatSignedMoney(summary.gap)}
            tone={summary ? toneOf(summary.gap) : "flat"}
          />
          <Metric
            label="最大 drawdown"
            value={summary && formatPercent(summary.maxDrawdown)}
            tone={summary ? toneOf(summary.maxDrawdown) : "flat"}
          />
          <Metric
            label="Sharpe ratio"
            value={risk?.sharpe == null ? null : formatDecimal(risk.sharpe)}
          />
          <Metric
            label="勝率"
            value={
              trades.winRate === null
                ? null
                : formatPercent(trades.winRate, 0).replace("+", "")
            }
          />
        </dl>

        <Link
          href={href}
          className="mt-auto inline-flex h-9 w-fit items-center gap-1.5 rounded-full border px-4 text-sm transition-colors hover:bg-foreground/8"
        >
          看這個策略
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      {summary === null ? (
        <EmptyState title="模擬帳戶還沒開始" className="min-h-56">
          帳戶從 {strategy.rule.startDate} 之後的第一個交易日開始，起始資金 NT$
          {formatMoney(strategy.rule.initialCash)}。
        </EmptyState>
      ) : (
        <ReturnChart ledger={ledger} initialCash={strategy.rule.initialCash} />
      )}
    </section>
  );
}

function StatusBadge({ summary }: { summary: AccountSummary | null }) {
  if (summary === null) return <Badge variant="outline">尚未開始</Badge>;
  return summary.shares > 0 ? (
    <Badge variant="secondary">持有中</Badge>
  ) : (
    <Badge variant="outline">空手</Badge>
  );
}

function Metric({
  label,
  value,
  tone = "flat",
}: {
  label: string;
  value: string | null;
  tone?: Tone;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "num truncate text-lg leading-tight font-medium",
          value === null ? "text-muted-foreground" : TONE_CLASS[tone],
        )}
      >
        {value ?? "—"}
      </dd>
    </div>
  );
}
