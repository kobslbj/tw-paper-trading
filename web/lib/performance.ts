import { drawdowns } from "./metrics";
import type { IsoDate, LedgerRow } from "./types";

/** Trading days in a year, used to turn daily numbers into yearly ones. */
export const DAYS_PER_YEAR = 252;

/**
 * Yearly figures from a short record swing wildly: one good week reads as
 * +200% a year. Below this many trading days they are left out.
 */
export const MIN_DAYS_TO_ANNUALIZE = 60;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: number[]) => sum(values) / values.length;

/** Each day's equity against the day before. The first day is measured against the starting cash. */
export function dailyReturns(equity: number[], initialCash: number): number[] {
  return equity.map((value, i) => value / (equity[i - 1] ?? initialCash) - 1);
}

export type RiskStats = {
  days: number;
  /** The four yearly figures are null below MIN_DAYS_TO_ANNUALIZE. */
  annualizedReturn: number | null;
  annualizedVolatility: number | null;
  /** Mean daily return over its standard deviation, yearly. The risk-free rate is taken as 0. */
  sharpe: number | null;
  /** Like Sharpe, but only days that lost money count as risk. */
  sortino: number | null;
  /** Yearly return over the deepest drawdown. */
  calmar: number | null;
  maxDrawdown: number;
  /** The longest run of trading days spent below an earlier high. */
  longestDrawdownDays: number;
  bestDay: number;
  worstDay: number;
  /** Fees and tax paid so far, in NT$. */
  totalCosts: number;
  /** Share of days that ended holding shares. */
  exposure: number;
};

/** Returns null while the ledger has no rows. */
export function riskStats(
  ledger: LedgerRow[],
  initialCash: number,
): RiskStats | null {
  const last = ledger.at(-1);
  if (last === undefined) return null;
  const equity = ledger.map((row) => row.equity);
  const returns = dailyReturns(equity, initialCash);
  const underwater = drawdowns(equity);
  const maxDrawdown = Math.min(...underwater);

  let longest = 0;
  let run = 0;
  for (const value of underwater) {
    run = value < 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  const days = ledger.length;
  const enough = days >= MIN_DAYS_TO_ANNUALIZE;
  const average = mean(returns);
  const deviation = Math.sqrt(
    sum(returns.map((r) => (r - average) ** 2)) / Math.max(days - 1, 1),
  );
  const downside = Math.sqrt(mean(returns.map((r) => Math.min(r, 0) ** 2)));
  const yearly = Math.sqrt(DAYS_PER_YEAR);
  const annualizedReturn = enough
    ? (last.equity / initialCash) ** (DAYS_PER_YEAR / days) - 1
    : null;

  return {
    days,
    annualizedReturn,
    annualizedVolatility: enough ? deviation * yearly : null,
    sharpe: enough && deviation > 0 ? (average / deviation) * yearly : null,
    sortino: enough && downside > 0 ? (average / downside) * yearly : null,
    calmar:
      annualizedReturn !== null && maxDrawdown < 0
        ? annualizedReturn / -maxDrawdown
        : null,
    maxDrawdown,
    longestDrawdownDays: longest,
    bestDay: Math.max(...returns),
    worstDay: Math.min(...returns),
    totalCosts: sum(ledger.map((row) => row.cost)),
    exposure: ledger.filter((row) => row.shares > 0).length / days,
  };
}

/** One purchase and the sale that closed it. */
export type RoundTrip = {
  entryDate: IsoDate;
  entryPrice: number;
  shares: number;
  /** null while the shares are still held. Then the exit fields describe the latest close. */
  exitDate: IsoDate | null;
  exitPrice: number;
  /** Trading days from the purchase to the sale. */
  days: number;
  /** Cash after the sale minus cash before the purchase, so fees and tax are included. */
  pnl: number;
  /** pnl over the cash before the purchase. */
  returnRate: number;
};

/** Pairs each BUY with the next SELL. A position still open is the last entry. */
export function roundTrips(ledger: LedgerRow[]): RoundTrip[] {
  const trips: RoundTrip[] = [];
  let entry: { row: LedgerRow; index: number; cashBefore: number } | null =
    null;
  const close = (exit: LedgerRow, index: number, closed: boolean) => {
    if (entry === null) return;
    const pnl = (closed ? exit.cash : exit.equity) - entry.cashBefore;
    trips.push({
      entryDate: entry.row.date,
      entryPrice: entry.row.close,
      shares: entry.row.shares,
      exitDate: closed ? exit.date : null,
      exitPrice: exit.close,
      days: index - entry.index,
      pnl,
      returnRate: pnl / entry.cashBefore,
    });
    entry = null;
  };

  ledger.forEach((row, index) => {
    if (row.action === "BUY") {
      // The ledger stores cash after the purchase, so add back what was spent.
      const cashBefore = row.cash + row.shares * row.close + row.cost;
      entry = { row, index, cashBefore };
    } else if (row.action === "SELL") {
      close(row, index, true);
    }
  });
  const last = ledger.at(-1);
  if (last !== undefined) close(last, ledger.length - 1, false);
  return trips;
}

/** Only closed round trips count. Every field but `closed` is null until one exists. */
export type TradeStats = {
  closed: number;
  wins: number;
  losses: number;
  winRate: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  /** Average win over average loss, as a positive number. */
  winLossRatio: number | null;
  /** All money won over all money lost. Above 1 means the wins are bigger in total. */
  profitFactor: number | null;
  /** Average profit per closed round trip, in NT$. */
  expectancy: number | null;
  averageDays: number | null;
};

export function tradeStats(trips: RoundTrip[]): TradeStats {
  const closed = trips.filter((trip) => trip.exitDate !== null);
  const wins = closed.filter((trip) => trip.pnl > 0).map((trip) => trip.pnl);
  const losses = closed.filter((trip) => trip.pnl < 0).map((trip) => trip.pnl);
  const averageWin = wins.length > 0 ? mean(wins) : null;
  const averageLoss = losses.length > 0 ? mean(losses) : null;
  const some = closed.length > 0;
  return {
    closed: closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: some ? wins.length / closed.length : null,
    averageWin,
    averageLoss,
    winLossRatio:
      averageWin !== null && averageLoss !== null
        ? averageWin / -averageLoss
        : null,
    profitFactor: losses.length > 0 ? sum(wins) / -sum(losses) : null,
    expectancy: some ? mean(closed.map((trip) => trip.pnl)) : null,
    averageDays: some ? mean(closed.map((trip) => trip.days)) : null,
  };
}

export type MonthReturn = {
  /** YYYY-MM */
  month: string;
  account: number;
  buyAndHold: number;
};

/** Return of each calendar month, measured from the last day of the month before. */
export function monthlyReturns(
  ledger: LedgerRow[],
  initialCash: number,
): MonthReturn[] {
  const months: MonthReturn[] = [];
  let previous = { equity: initialCash, buyAndHoldEquity: initialCash };
  ledger.forEach((row, i) => {
    const month = row.date.slice(0, 7);
    if (ledger[i + 1]?.date.slice(0, 7) === month) return;
    months.push({
      month,
      account: row.equity / previous.equity - 1,
      buyAndHold: row.buyAndHoldEquity / previous.buyAndHoldEquity - 1,
    });
    previous = row;
  });
  return months;
}

/** One row of the monthly heat map. */
export type YearReturns = {
  year: string;
  /** January first. null for a month with no ledger rows. */
  months: (number | null)[];
  /** The months compounded, so it equals the return over the part of the year on record. */
  total: number;
};

/** Lays monthly returns out as one row per year, newest year first. */
export function byYear(
  months: { month: string; value: number }[],
): YearReturns[] {
  const years = new Map<string, YearReturns>();
  for (const { month, value } of months) {
    const year = month.slice(0, 4);
    const row = years.get(year) ?? {
      year,
      months: Array.from({ length: 12 }, () => null),
      total: 0,
    };
    row.months[Number(month.slice(5, 7)) - 1] = value;
    row.total = (1 + row.total) * (1 + value) - 1;
    years.set(year, row);
  }
  return [...years.values()].sort((a, b) => b.year.localeCompare(a.year));
}
