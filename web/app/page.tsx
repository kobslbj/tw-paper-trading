import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ReturnChart } from "@/components/charts/return-chart";
import { EmptyState } from "@/components/panel";
import { Stat, StatRow, TONE_CLASS } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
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
import { loadData } from "@/lib/load";
import {
  type AccountSummary,
  summarize,
  summarizePortfolio,
} from "@/lib/metrics";
import {
  type RiskStats,
  riskStats,
  roundTrips,
  type TradeStats,
  tradeStats,
} from "@/lib/performance";
import { STRATEGIES, type Strategy } from "@/lib/strategies";
import type { LedgerRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function OverviewPage() {
  const accounts = STRATEGIES.map((strategy) => {
    const { ledger } = loadData(strategy);
    return {
      strategy,
      ledger,
      initialCash: strategy.rule.initialCash,
      summary: summarize(ledger, strategy.rule.initialCash),
      risk: riskStats(ledger, strategy.rule.initialCash),
      trades: tradeStats(roundTrips(ledger)),
    };
  });
  const portfolio = summarizePortfolio(accounts);
  const hasStarted = portfolio.started > 0;

  return (
    <>
      <StatRow>
        <Stat
          label="策略"
          value={formatWhole(portfolio.strategies)}
          note={`${portfolio.started} 個已經開始`}
        />
        <Stat
          label="合計資產 (NT$)"
          value={formatMoney(portfolio.equity)}
          note={`起始 ${formatMoney(portfolio.initialCash)}`}
        />
        <Stat
          label="合計報酬"
          value={hasStarted ? formatPercent(portfolio.totalReturn) : null}
          tone={toneOf(portfolio.totalReturn)}
          note={
            hasStarted &&
            formatSignedMoney(portfolio.equity - portfolio.initialCash)
          }
        />
        <Stat
          label="和一直持有的差距"
          explain={GLOSSARY.gap}
          value={hasStarted ? formatSignedMoney(portfolio.gap) : null}
          tone={toneOf(portfolio.gap)}
          note={hasStarted && "所有策略相加"}
        />
        <Stat
          label="交易次數"
          value={hasStarted ? formatWhole(portfolio.trades) : null}
          note={hasStarted && "買和賣各算一次"}
        />
        <Stat
          label="最近的紀錄"
          value={portfolio.asOf}
          note={hasStarted ? "帳本的最後一天" : "還沒有策略開始"}
        />
      </StatRow>

      <h1 className="mt-2 text-sm font-medium">全部策略</h1>
      {accounts.map((account) => (
        <StrategyCard key={account.strategy.id} {...account} />
      ))}
    </>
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
