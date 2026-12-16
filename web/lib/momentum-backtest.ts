import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv";

/**
 * The backtest of the intraday-momentum rule, written by
 * src/paper_trader/backtest_momentum.py into data/backtests/intraday-momentum/.
 * The rule and the failure conditions were fixed before it was run.
 */
export const MOMENTUM_ID = "intraday-momentum";
export const MOMENTUM_NAME = "盤中動能";

/** The accounts the backtest follows, in the order the page lists them. */
export const MOMENTUM_RUNS = [
  { key: "strategy", column: "strategy", name: "盤中動能" },
  {
    key: "open_sell_control",
    column: "open_sell_control",
    name: "對照：開盤賣、收盤買",
  },
  { key: "plain_momentum", column: "plain_momentum", name: "一般動能" },
  { key: "universe_hold", column: "universe_hold", name: "同一批股票一直持有" },
  {
    key: "universe_rebalanced",
    column: "universe_rebalanced",
    name: "同一批股票每季調回等權重",
  },
  { key: "bench_0050", column: "bench_0050", name: "0050 一直持有" },
] as const;

export type MomentumRunKey = (typeof MOMENTUM_RUNS)[number]["key"];

export type MomentumRun = {
  total_return: number;
  annualized_return: number;
  annualized_volatility: number;
  sharpe: number;
  max_drawdown: number;
  costs: number;
  turnover_per_year: number;
  periods: Record<string, number>;
};

export type MomentumSummary = {
  id: string;
  generated_at: string;
  period: { from: string; to: string };
  config: {
    lookback: number;
    holdings: number;
    trade_lag: number;
    skip_after_listing: number;
    initial_cash: number;
    fee_rate: number;
    min_fee: number;
    sell_tax_rate: number;
  };
  universe: { stocks: number; with_price_on_first_day: number };
  rebalances: number;
  trades_near_price_limit: {
    buys: number;
    sells: number;
    buys_near_limit_up: number;
    sells_near_limit_down: number;
  };
  runs: Record<MomentumRunKey, MomentumRun>;
  /** Each failure condition, true when the rule failed it. */
  failures: {
    did_not_beat_universe_hold: boolean;
    did_not_beat_plain_momentum: boolean;
    lost_to_universe_hold_in_a_period: boolean;
  };
  passed: boolean;
};

export type MomentumEquityRow = { date: string } & Record<
  MomentumRunKey,
  number
>;

export type MomentumHolding = {
  tradeDay: string;
  stock: string;
  name: string;
  value: number;
};

export type MomentumBacktest = {
  summary: MomentumSummary;
  /** Trading days of prices the daily job has stored so far. The rule needs `config.lookback` of them. */
  daysCollected: number;
  equity: MomentumEquityRow[];
  holdings: MomentumHolding[];
};

export function loadMomentumBacktest(): MomentumBacktest {
  const dir = path.resolve(
    /* turbopackIgnore: true */ path.join("..", "data", "backtests"),
    MOMENTUM_ID,
  );
  const read = (name: string) => {
    const file = path.join(dir, name);
    return { text: readFileSync(file, "utf8"), file };
  };
  const summary = read("summary.json");
  const equity = read("equity.csv");
  const holdings = read("holdings.csv");
  const prices = path.resolve(
    /* turbopackIgnore: true */ path.join("..", "data", MOMENTUM_ID),
    "prices.csv",
  );
  const days = new Set(
    parseCsv(readFileSync(prices, "utf8"), prices).map(
      ({ cells: row }) => row.date,
    ),
  );
  return {
    summary: JSON.parse(summary.text) as MomentumSummary,
    daysCollected: days.size,
    equity: parseCsv(equity.text, equity.file).map(({ cells: row }) => ({
      date: row.date,
      strategy: Number(row.strategy),
      open_sell_control: Number(row.open_sell_control),
      plain_momentum: Number(row.plain_momentum),
      universe_hold: Number(row.universe_hold),
      universe_rebalanced: Number(row.universe_rebalanced),
      bench_0050: Number(row.bench_0050),
    })),
    holdings: parseCsv(holdings.text, holdings.file).map(({ cells: row }) => ({
      tradeDay: row.trade_day,
      stock: row.stock,
      name: row.name,
      value: Number(row.value),
    })),
  };
}

/**
 * The return of each calendar year, oldest first. `rows` are closes in date
 * order; `startValue` is what the account was worth before its first row.
 * The first and last years are usually not whole years.
 */
export function yearlyReturns(
  rows: { date: string; value: number }[],
  startValue: number,
): { year: string; value: number }[] {
  const lastOfYear = new Map<string, number>();
  for (const row of rows) lastOfYear.set(row.date.slice(0, 4), row.value);
  let previous = startValue;
  return [...lastOfYear].map(([year, value]) => {
    const change = value / previous - 1;
    previous = value;
    return { year, value: change };
  });
}
