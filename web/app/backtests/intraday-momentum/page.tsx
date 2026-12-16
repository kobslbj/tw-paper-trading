import type { Metadata } from "next";
import { BackToOverview } from "@/components/back-to-overview";
import { type ChartSeries, TimeChart } from "@/components/charts/time-chart";
import { MetricList, MetricRow } from "@/components/metric-list";
import { Panel } from "@/components/panel";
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
  formatWhole,
  toneOf,
} from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import { drawdowns } from "@/lib/metrics";
import {
  loadMomentumBacktest,
  MOMENTUM_NAME,
  MOMENTUM_RUNS,
  type MomentumRunKey,
  yearlyReturns,
} from "@/lib/momentum-backtest";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: MOMENTUM_NAME };

/** The runs the yearly table and the chart show. The control and the reference line are left to the comparison table. */
const MAIN_RUNS: MomentumRunKey[] = [
  "strategy",
  "plain_momentum",
  "universe_hold",
  "bench_0050",
];

const PERIOD_LABEL: Record<string, string> = {
  "2019-2022": "2019-10 到 2022",
  "2023-2026": "2023 到 2026",
};

export default function MomentumBacktestPage() {
  const { summary, equity, holdings, daysCollected } = loadMomentumBacktest();
  const { config, runs, failures } = summary;
  const rule = runs.strategy;
  const hold = runs.universe_hold;
  const plain = runs.plain_momentum;
  const nameOf = (key: MomentumRunKey) =>
    MOMENTUM_RUNS.find((run) => run.key === key)?.name ?? key;

  const line = (
    key: MomentumRunKey,
    color: ChartSeries["color"],
    dashed = false,
  ): ChartSeries => ({
    name: nameOf(key),
    kind: "line",
    color,
    style: "money",
    dashed,
    data: equity.map((row) => ({ time: row.date, value: row[key] })),
  });
  const ruleDrawdown = drawdowns(equity.map((row) => row.strategy));
  const holdDrawdown = drawdowns(equity.map((row) => row.universe_hold));
  const series: ChartSeries[] = [
    line("strategy", "strategy"),
    line("plain_momentum", "up", true),
    line("universe_hold", "signal", true),
    line("bench_0050", "benchmark", true),
    {
      name: "Drawdown 盤中動能",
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
      name: "Drawdown 同一批股票",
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

  const byYear = MAIN_RUNS.map((key) =>
    yearlyReturns(
      equity.map((row) => ({ date: row.date, value: row[key] })),
      config.initial_cash,
    ),
  );
  const yearsWon = (byYear[0] ?? []).filter(
    (row, i) => row.value > (byYear[1]?.[i]?.value ?? 0),
  ).length;

  const conditions = [
    {
      text: "扣成本後，累計報酬贏過同一批股票一直持有",
      failed: failures.did_not_beat_universe_hold,
      detail: `${formatPercent(rule.total_return, 0)} 對 ${formatPercent(hold.total_return, 0)}`,
    },
    {
      text: "扣成本後，累計報酬贏過一般動能",
      failed: failures.did_not_beat_plain_momentum,
      detail: `${formatPercent(rule.total_return, 0)} 對 ${formatPercent(plain.total_return, 0)}`,
    },
    {
      text: "前後兩段都沒有輸給同一批股票一直持有",
      failed: failures.lost_to_universe_hold_in_a_period,
      detail: Object.keys(rule.periods)
        .map(
          (period) =>
            `${PERIOD_LABEL[period] ?? period}：${formatPercent(rule.periods[period] ?? 0, 0)} 對 ${formatPercent(hold.periods[period] ?? 0, 0)}`,
        )
        .join("；"),
    },
  ];

  const lastDay = holdings.at(-1)?.tradeDay;
  const latest = holdings.filter((row) => row.tradeDay === lastDay);

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <BackToOverview />
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl leading-tight font-medium tracking-tight">
            {MOMENTUM_NAME}
          </h1>
          <Badge variant="outline">
            {summary.passed ? "回測通過" : "回測未通過"}
          </Badge>
          <Badge variant="outline" className="text-muted-foreground">
            歷史回測，不是模擬帳戶
          </Badge>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          每季從 {summary.universe.stocks} 檔裡挑過去 {config.lookback}{" "}
          個交易日「開盤到收盤」報酬加總最高的 {config.holdings}{" "}
          檔，等權重持有。規則、參數和失敗條件都在 2026-12-16
          跑回測之前寫死，回測只跑一次。通過只代表可以開始模擬交易：下面的數字用的是今天才挑的名單，會比真正執行時好看很多。
        </p>
      </div>

      <StatRow>
        <Stat
          label="年化報酬"
          value={formatPercent(rule.annualized_return, 1)}
          tone={toneOf(rule.annualized_return)}
          note={`同一批持有 ${formatPercent(hold.annualized_return, 1)}`}
        />
        <Stat
          label="Sharpe ratio"
          explain={GLOSSARY.sharpe}
          value={formatDecimal(rule.sharpe)}
          note={`同一批持有 ${formatDecimal(hold.sharpe)}`}
        />
        <Stat
          label="最大 drawdown"
          explain={GLOSSARY.maxDrawdown}
          value={formatPercent(rule.max_drawdown, 1)}
          tone="down"
          note={`同一批持有 ${formatPercent(hold.max_drawdown, 1)}`}
        />
        <Stat
          label="換股次數"
          value={formatWhole(summary.rebalances)}
          note={`每年換掉資產的 ${rule.turnover_per_year.toFixed(1)} 倍`}
        />
        <Stat
          label="付掉的成本 (NT$)"
          explain={GLOSSARY.costs}
          value={formatMoney(rule.costs)}
          note={`起始 ${formatMoney(config.initial_cash)}`}
        />
        <Stat
          label="贏過一般動能的年數"
          value={`${yearsWon} / ${byYear[0]?.length ?? 0}`}
          note="見下面的逐年報酬"
        />
      </StatRow>

      <Panel title="事前訂的失敗條件" aside="任何一項不成立就不開始模擬交易">
        <ul className="divide-y">
          {conditions.map((condition) => (
            <li
              key={condition.text}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm"
            >
              <span className="flex items-center gap-2.5">
                <Badge
                  variant={condition.failed ? "outline" : "secondary"}
                  className="shrink-0"
                >
                  {condition.failed ? "未通過" : "通過"}
                </Badge>
                {condition.text}
              </span>
              <span className="num text-xs text-muted-foreground">
                {condition.detail}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="資產走勢"
        aside={`${summary.period.from} 到 ${summary.period.to}，起始 ${formatMoney(config.initial_cash)} 元`}
      >
        <TimeChart series={series} height={460} lowerPaneHeight={130} />
      </Panel>

      <Panel title="跟什麼比" aside="都扣了成本">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead />
              <TableHead className="text-right">年化報酬</TableHead>
              <TableHead className="text-right">Sharpe</TableHead>
              <TableHead className="text-right">最大 drawdown</TableHead>
              {Object.keys(rule.periods).map((period) => (
                <TableHead key={period} className="text-right">
                  {PERIOD_LABEL[period] ?? period}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="num">
            {MOMENTUM_RUNS.map((run) => {
              const stats = runs[run.key];
              return (
                <TableRow key={run.key}>
                  <TableCell className="font-sans">{run.name}</TableCell>
                  <TableCell className="text-right">
                    {formatPercent(stats.annualized_return, 1)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatDecimal(stats.sharpe)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatPercent(stats.max_drawdown, 1)}
                  </TableCell>
                  {Object.keys(rule.periods).map((period) => (
                    <TableCell key={period} className="text-right">
                      {formatPercent(stats.periods[period] ?? 0, 0)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          「同一批股票一直持有」是第一天把錢平均買進當時有股價的{" "}
          {summary.universe.with_price_on_first_day}{" "}
          檔，之後不動。「一般動能」用同樣的規則，只把訊號換成 {config.lookback}{" "}
          日總報酬，用來看「只取盤中」有沒有多出東西。「開盤賣、收盤買」和「每季調回等權重」只供參考，不列入失敗條件。
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="逐年報酬" aside="第一年從 10 月起，最後一年到 12-15">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>年</TableHead>
                {MAIN_RUNS.map((key) => (
                  <TableHead key={key} className="text-right">
                    {nameOf(key)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="num">
              {(byYear[0] ?? []).map((row, i) => (
                <TableRow key={row.year}>
                  <TableCell>{row.year}</TableCell>
                  {byYear.map((column, j) => {
                    const value = column[i]?.value ?? 0;
                    return (
                      <TableCell
                        key={MAIN_RUNS[j]}
                        className={cn("text-right", TONE_CLASS[toneOf(value)])}
                      >
                        {formatPercent(value, 0)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            盤中動能只在 {yearsWon} 年贏過一般動能。累計贏它，很大一部分來自
            2026 這一年。
          </p>
        </Panel>
        <Panel title="規則">
          <MetricList>
            <MetricRow
              label="股票池"
              value={`${summary.universe.stocks} 檔，名單固定`}
            />
            <MetricRow
              label="訊號"
              value={`過去 ${config.lookback} 個交易日 ln(收盤 ÷ 開盤) 加總`}
            />
            <MetricRow
              label="持有"
              value={`訊號最高的 ${config.holdings} 檔，等權重，只做多`}
            />
            <MetricRow label="換股" value="每季最後一個交易日收盤後排名" />
            <MetricRow
              label="成交"
              value={`季末後第 ${config.trade_lag} 個交易日收盤，買賣同時`}
            />
            <MetricRow
              label="手續費／賣出證交稅"
              value={`${(config.fee_rate * 100).toFixed(4)}%（最低 ${config.min_fee} 元）／${(config.sell_tax_rate * 100).toFixed(1)}%`}
            />
            <MetricRow
              label="剛掛牌的股票"
              value={`上市櫃後第 ${config.skip_after_listing + 1} 個交易日起才使用`}
            />
          </MetricList>
        </Panel>
      </div>

      <Panel
        title="最後一次換股後的持股"
        aside={<span className="num">{lastDay}</span>}
      >
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 px-4 py-4 text-sm sm:grid-cols-4 lg:grid-cols-5">
          {latest.map((row) => (
            <li key={row.stock} className="truncate">
              <span className="num text-muted-foreground">{row.stock}</span>{" "}
              {row.name}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title="模擬交易"
        aside={
          <span className="num">
            已存 {daysCollected} / {config.lookback} 個交易日
          </span>
        }
      >
        <p className="px-4 py-4 text-sm leading-relaxed">
          每日執行從 2026-12-16 起把 {summary.universe.stocks}{" "}
          檔的開盤價和收盤價存下來，來源是證交所和櫃買中心的開放資料。規則需要{" "}
          {config.lookback}{" "}
          個交易日才有訊號，所以存滿之後的第一個季末才會寫下第一批要持有的股票。在那之前這個策略沒有模擬交易的紀錄。
        </p>
      </Panel>

      <Panel title="讀這份回測之前">
        <ul className="flex list-disc flex-col gap-2 py-4 pr-4 pl-8 text-sm leading-relaxed">
          <li>
            股票池是今天挑的名單，有倖存者偏差。什麼都不選、全部買進持有就有年化{" "}
            {formatPercent(hold.annualized_return, 1)}，0050 只有{" "}
            {formatPercent(runs.bench_0050.annualized_return, 1)}
            。這個差距就是名單帶來的，策略的數字也含著它。
          </li>
          <li>
            訂規則的人在訂之前已經看過 2019 到 2026
            年的盤中報酬，所以這段回測不是沒看過的資料。只有開始模擬交易之後的紀錄才算。
          </li>
          <li>
            資料從 2019-01 開始，要 {config.lookback}{" "}
            個交易日才有訊號，所以第一次成交是 {summary.period.from}
            ，第一段不是完整的 2019 到 2022 年。
          </li>
          <li>
            以金額計算，不限整數股。假設一定能用收盤價成交：
            {summary.trades_near_price_limit.buys +
              summary.trades_near_price_limit.sells}{" "}
            筆買賣裡，有 {summary.trades_near_price_limit.buys_near_limit_up}{" "}
            筆買在接近漲停、
            {summary.trades_near_price_limit.sells_near_limit_down}{" "}
            筆賣在接近跌停，實際上可能成交不了。
          </li>
          <li>
            股價用還原權息價，等於股利當天再投入。資料庫的還原價漏了 6
            筆減資，已另外修正。
          </li>
          <li>
            泓德能源（6873）和 6869 在 2024
            年被選中時還在創新板，一般投資人當時可能有資格限制。
          </li>
          <li>
            歷史股價不在這個 repo
            裡，所以別人無法重跑這份回測，只能看結果和程式。
          </li>
          <li>這是回測，不是預測，也不是投資建議。</li>
        </ul>
      </Panel>
    </>
  );
}
