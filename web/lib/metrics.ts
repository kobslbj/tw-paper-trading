import type { IsoDate, LedgerRow, PriceRow } from "./types";

/** One day on the signal chart. */
export type SignalPoint = {
  date: IsoDate;
  close: number;
  volume: number;
  /** Today's volume divided by the mean of the previous `lookback` days. */
  ratio: number | null;
  hit: boolean;
};

/**
 * The same calculation as volume_ratio() and hits() in
 * src/paper_trader/strategy.py, repeated here so the chart can show days from
 * before decisions.csv existed. The first `lookback` days have no ratio.
 */
export function volumeSignals(
  prices: PriceRow[],
  lookback: number,
  multiple: number,
): SignalPoint[] {
  return prices.map((row, i) => {
    const previous = prices.slice(i - lookback, i);
    const ratio =
      i < lookback
        ? null
        : row.volume /
          (previous.reduce((sum, p) => sum + p.volume, 0) / lookback);
    return { ...row, ratio, hit: ratio !== null && ratio > multiple };
  });
}

/**
 * How far each value sits below the highest value seen so far.
 * 0 means a new high. -0.1 means 10% below the earlier high.
 */
export function drawdowns(values: number[]): number[] {
  let peak = Number.NEGATIVE_INFINITY;
  return values.map((value) => {
    peak = Math.max(peak, value);
    return value / peak - 1;
  });
}

/** The numbers in the tiles at the top of the overview page. */
export type AccountSummary = {
  asOf: IsoDate;
  days: number;
  equity: number;
  /** Return since the starting cash. 0.05 means +5%. */
  totalReturn: number;
  buyAndHoldEquity: number;
  buyAndHoldReturn: number;
  /** Paper account minus buy-and-hold, in NT$. Negative means the rule is behind. */
  gap: number;
  /** The same gap as a difference of the two returns. */
  gapInReturn: number;
  /** Number of BUY and SELL rows, the first purchase included. */
  trades: number;
  /** Share of days that ended with no shares. */
  shareOfDaysInCash: number;
  /** The deepest drawdown so far, 0 or negative. */
  maxDrawdown: number;
  shares: number;
  cash: number;
  /** Cash dividends received so far, in NT$. Already part of `cash` and `equity`. */
  dividends: number;
};

/** Returns null while the ledger has no rows. */
export function summarize(
  ledger: LedgerRow[],
  initialCash: number,
): AccountSummary | null {
  const last = ledger.at(-1);
  if (last === undefined) return null;
  const totalReturn = last.equity / initialCash - 1;
  const buyAndHoldReturn = last.buyAndHoldEquity / initialCash - 1;
  return {
    asOf: last.date,
    days: ledger.length,
    equity: last.equity,
    totalReturn,
    buyAndHoldEquity: last.buyAndHoldEquity,
    buyAndHoldReturn,
    gap: last.equity - last.buyAndHoldEquity,
    gapInReturn: totalReturn - buyAndHoldReturn,
    trades: ledger.filter((row) => row.action !== null).length,
    shareOfDaysInCash:
      ledger.filter((row) => row.shares === 0).length / ledger.length,
    maxDrawdown: Math.min(...drawdowns(ledger.map((row) => row.equity))),
    shares: last.shares,
    cash: last.cash,
    dividends: ledger.reduce((total, row) => total + row.dividend, 0),
  };
}
