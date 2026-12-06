import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignalChart } from "@/components/charts/signal-chart";
import { EmptyState, Panel } from "@/components/panel";
import { Stat, StatRow } from "@/components/stat";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPrice, formatRatio, formatWhole } from "@/lib/format";
import { loadData } from "@/lib/load";
import { volumeSignals } from "@/lib/metrics";
import { findStrategy } from "@/lib/strategies";

export const metadata: Metadata = { title: "訊號" };

type Props = { params: Promise<{ id: string }> };

// See the note in ../layout.tsx: the whole page depends on the address.
export const instant = false;

export default async function SignalsPage({ params }: Props) {
  const strategy = findStrategy((await params).id);
  if (strategy === undefined) notFound();
  const RULE = strategy.rule;
  const { prices } = loadData(strategy);
  const signals = volumeSignals(prices, RULE.lookback, RULE.multiple);
  const withRatio = signals.filter((day) => day.ratio !== null);
  const hits = signals.filter((day) => day.hit).reverse();
  const latest = withRatio.at(-1);
  const highest = withRatio.reduce<(typeof withRatio)[number] | undefined>(
    (best, day) =>
      best === undefined || (day.ratio ?? 0) > (best.ratio ?? 0) ? day : best,
    undefined,
  );

  return (
    <>
      <StatRow>
        <Stat
          label="最近一天的倍數"
          value={latest?.ratio == null ? null : formatRatio(latest.ratio)}
          note={latest?.date}
        />
        <Stat
          label="門檻"
          value={formatRatio(RULE.multiple)}
          note={`前 ${RULE.lookback} 個交易日均量`}
        />
        <Stat
          label="觸發次數"
          value={withRatio.length > 0 ? formatWhole(hits.length) : null}
          note={withRatio.length > 0 && `${withRatio.length} 天裡`}
        />
        <Stat
          label="最高倍數"
          value={highest?.ratio == null ? null : formatRatio(highest.ratio)}
          note={highest?.date}
        />
        <Stat
          label="最近收盤價"
          value={latest ? formatPrice(latest.close) : null}
          note={latest?.date}
        />
        <Stat
          label="有價量資料的天數"
          value={formatWhole(signals.length)}
          note={signals[0] && `從 ${signals[0].date}`}
        />
      </StatRow>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="收盤價和成交量倍數">
          {signals.length === 0 ? (
            <EmptyState title="還沒有價量資料" className="h-80">
              每個交易日收盤後，程式會從證交所抓當天的收盤價和成交量。
            </EmptyState>
          ) : (
            <>
              <SignalChart signals={signals} multiple={RULE.multiple} />
              {withRatio.length === 0 && (
                <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
                  倍數要有前 {RULE.lookback}{" "}
                  個交易日的成交量才算得出來，現在只有 {signals.length}{" "}
                  天，所以下半部還是空的。
                </p>
              )}
            </>
          )}
        </Panel>

        <Panel title="觸發日" aside={`超過 ${RULE.multiple}×`}>
          {hits.length === 0 ? (
            <EmptyState title="這段期間沒有觸發">
              成交量超過前 {RULE.lookback} 個交易日均量的 {RULE.multiple}{" "}
              倍，才算觸發。
            </EmptyState>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>日期</TableHead>
                  <TableHead className="text-right">倍數</TableHead>
                  <TableHead className="text-right">收盤價</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="num">
                {hits.map((day) => (
                  <TableRow key={day.date}>
                    <TableCell>{day.date}</TableCell>
                    <TableCell className="text-right text-signal">
                      {day.ratio === null ? "—" : formatRatio(day.ratio)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatPrice(day.close)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        這張圖的倍數是網頁用 prices_{RULE.stockNo}.csv
        重新算的，算法和每天執行的 Python
        程式相同。當時實際寫下的數字在「決定紀錄」。
      </p>
    </>
  );
}
