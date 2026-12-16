import { notFound } from "next/navigation";
import { AccountChart } from "@/components/charts/account-chart";
import { EmptyState, Panel } from "@/components/panel";
import { Stat, StatRow, TONE_CLASS } from "@/components/stat";
import {
  formatMoney,
  formatPercent,
  formatPrice,
  formatRatio,
  formatSignedMoney,
  formatWhole,
  toneOf,
} from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import { loadData } from "@/lib/load";
import { summarize } from "@/lib/metrics";
import { findStrategy } from "@/lib/strategies";
import type { DecisionRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

// See the note in ./layout.tsx: the whole page depends on the address.
export const instant = false;

export default async function StrategyPage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const RULE = strategy.rule;
  const { ledger, decisions } = loadData(strategy);
  const summary = summarize(ledger, RULE.initialCash);
  const latestDecision = decisions.at(-1);

  return (
    <>
      <StatRow>
        <Stat
          label="目前資產 (NT$)"
          value={summary && formatMoney(summary.equity)}
          note={
            summary
              ? `起始 ${formatMoney(RULE.initialCash)}`
              : `${RULE.startDate} 起算`
          }
        />
        <Stat
          label="累計報酬"
          value={summary && formatPercent(summary.totalReturn)}
          tone={summary ? toneOf(summary.totalReturn) : "flat"}
          note={
            summary && `一直持有 ${formatPercent(summary.buyAndHoldReturn)}`
          }
        />
        <Stat
          label="和一直持有的差距"
          explain={GLOSSARY.gap}
          value={summary && formatSignedMoney(summary.gap)}
          tone={summary ? toneOf(summary.gap) : "flat"}
          note={
            summary &&
            `${formatPercent(summary.gapInReturn).replace("%", "")} 個百分點`
          }
        />
        <Stat
          label="最大 drawdown"
          explain={GLOSSARY.maxDrawdown}
          value={summary && formatPercent(summary.maxDrawdown)}
          tone={summary ? toneOf(summary.maxDrawdown) : "flat"}
          note={summary && `${summary.days} 個交易日`}
        />
        <Stat
          label="交易次數"
          value={summary && formatWhole(summary.trades)}
          note={summary && "買和賣各算一次"}
        />
        <Stat
          label="空手天數比例"
          value={
            summary &&
            formatPercent(summary.shareOfDaysInCash, 1).replace("+", "")
          }
          note={summary && (summary.shares > 0 ? "現在持有" : "現在空手")}
        />
      </StatRow>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel
          title="資產曲線和 drawdown"
          aside={summary && <span className="num">到 {summary.asOf}</span>}
        >
          {summary === null ? (
            <EmptyState title="模擬帳戶還沒開始" className="h-80">
              帳戶從 {RULE.startDate} 之後的第一個交易日開始，起始資金 NT$
              {formatMoney(RULE.initialCash)}
              。那天收盤後這裡會出現第一個點，之後每個交易日多一個。
            </EmptyState>
          ) : (
            <>
              <AccountChart ledger={ledger} />
              {summary.days < 5 && (
                <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
                  目前只有 {summary.days}{" "}
                  個交易日的紀錄，所以圖上是幾個點，還看不出曲線。
                </p>
              )}
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-3">
          <Panel title="下一個收盤的計畫">
            {latestDecision ? (
              <NextPlan decision={latestDecision} multiple={RULE.multiple} />
            ) : (
              <EmptyState title="還沒有決定紀錄">
                每個交易日收盤後，程式會寫下隔天收盤要持有還是空手。
              </EmptyState>
            )}
          </Panel>

          <Panel title="帳戶現況">
            {summary ? (
              <dl className="divide-y text-sm">
                <Row label="持有股數" value={formatWhole(summary.shares)} />
                <Row label="現金" value={formatMoney(summary.cash)} />
                <Row
                  label="累計收到的股利"
                  value={formatMoney(summary.dividends)}
                />
                <Row
                  label="一直持有的資產"
                  value={formatMoney(summary.buyAndHoldEquity)}
                />
                <Row label="紀錄天數" value={formatWhole(summary.days)} />
              </dl>
            ) : (
              <EmptyState title="帳本是空的">
                第一筆紀錄會在 {RULE.startDate} 之後的第一個交易日出現。
              </EmptyState>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function NextPlan({
  decision,
  multiple,
}: {
  decision: DecisionRow;
  multiple: number;
}) {
  const hold = decision.holdAfterNextClose;
  return (
    <div>
      <div className="flex items-baseline justify-between px-4 py-4">
        <span className="text-2xl font-medium tracking-tight">
          {hold ? "持有 0050" : "空手"}
        </span>
        <span className="num text-xs text-muted-foreground">
          依 {decision.asOf} 的資料
        </span>
      </div>
      <dl className="divide-y border-t text-sm">
        <Row label="收盤價" value={formatPrice(decision.close)} />
        <Row
          label={`成交量倍數（門檻 ${multiple}×）`}
          value={
            decision.volumeRatio === null
              ? "—"
              : formatRatio(decision.volumeRatio)
          }
          className={decision.hit ? "text-signal" : undefined}
        />
        <Row
          label="當天是否觸發"
          value={decision.hit ? "觸發" : "沒有"}
          className={decision.hit ? "text-signal" : undefined}
        />
      </dl>
    </div>
  );
}

function Row({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("num", TONE_CLASS.flat, className)}>{value}</dd>
    </div>
  );
}
