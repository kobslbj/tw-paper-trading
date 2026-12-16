import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv";

/**
 * A historical backtest worked out somewhere else and dropped into
 * data/backtests/<id>/ as three files. Unlike a strategy it has no daily
 * record: the whole history was computed in one run, after the fact.
 */
export type BacktestRef = { id: string; name: string };

export const BACKTESTS: readonly BacktestRef[] = [
  { id: "formo-alert-price", name: "Formo 警報價回測" },
];

export type BacktestStats = {
  totalReturn: number;
  annualizedReturn: number;
  sharpe: number;
  maxDrawdown: number;
};

export type BacktestSummary = {
  id: string;
  name: string;
  generatedAt: string;
  period: { from: string; to: string };
  rule: {
    buy: string;
    sell: string;
    execution: string;
    valuation: string;
    multiples: {
      pessimisticMultiple: number;
      neutralMultiple: number;
      optimisticMultiple: number;
    };
  };
  simulation: {
    initialCash: number;
    maxPositions: number;
    feeRate: number;
    minFee: number;
    sellTaxRate: number;
  };
  universe: { companies: number; withPriceOnFirstDay: number };
  strategy: BacktestStats & {
    trades: number;
    closedTrades: number;
    winRate: number | null;
    shareOfDaysInvested: number;
    openPositions: number;
  };
  universeHold: BacktestStats;
  bench0050: BacktestStats;
  caveats: string[];
};

export type BacktestEquityRow = {
  date: string;
  equity: number;
  cash: number;
  positions: number;
  universeHoldEquity: number;
  bench0050Equity: number;
};

export type BacktestTrade = {
  signalDate: string;
  tradeDate: string;
  ticker: string;
  name: string;
  action: "BUY" | "SELL";
  price: number;
  shares: number;
  amount: number;
  feeAndTax: number;
  signalClose: number;
  alertPrice: number;
  neutralValue: number;
  valueAsOf: string;
  /** Only on a SELL: what the round trip made after costs. */
  pnl: number | null;
};

export type Backtest = {
  summary: BacktestSummary;
  equity: BacktestEquityRow[];
  trades: BacktestTrade[];
};

export function findBacktest(id: string): BacktestRef | undefined {
  return BACKTESTS.find((backtest) => backtest.id === id);
}

/**
 * Read one backtest. Runs on the server while the page is built. Always reads
 * the real data folder: DATA_DIR only swaps the paper account's files.
 */
export function loadBacktest(ref: BacktestRef): Backtest {
  const dir = path.resolve(
    /* turbopackIgnore: true */ path.join("..", "data", "backtests"),
    ref.id,
  );
  const read = (name: string) => {
    const file = path.join(dir, name);
    return { text: readFileSync(file, "utf8"), file };
  };
  const summary = read("summary.json");
  const equity = read("equity.csv");
  const trades = read("trades.csv");
  return {
    summary: JSON.parse(summary.text) as BacktestSummary,
    equity: parseCsv(equity.text, equity.file).map(({ cells: row }) => ({
      date: row.date,
      equity: Number(row.equity),
      cash: Number(row.cash),
      positions: Number(row.positions),
      universeHoldEquity: Number(row.universe_hold_equity),
      bench0050Equity: Number(row.bench_0050_equity),
    })),
    trades: parseCsv(trades.text, trades.file).map(({ cells: row }) => ({
      signalDate: row.signal_date,
      tradeDate: row.trade_date,
      ticker: row.ticker,
      name: row.name,
      action: row.action === "SELL" ? "SELL" : "BUY",
      price: Number(row.price),
      shares: Number(row.shares),
      amount: Number(row.amount),
      feeAndTax: Number(row.fee_and_tax),
      signalClose: Number(row.signal_close),
      alertPrice: Number(row.alert_price),
      neutralValue: Number(row.neutral_value),
      valueAsOf: row.value_as_of,
      pnl: row.pnl === "" ? null : Number(row.pnl),
    })),
  };
}
