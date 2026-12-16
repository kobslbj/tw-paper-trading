import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLedger } from "./csv";
import { summarize } from "./metrics";
import {
  byYear,
  dailyReturns,
  MIN_DAYS_TO_ANNUALIZE,
  monthlyReturns,
  riskStats,
  roundTrips,
  tradeStats,
} from "./performance";
import type { IsoDate, LedgerRow } from "./types";

const row = (date: string, fields: Partial<LedgerRow>): LedgerRow => ({
  date: date as IsoDate,
  close: 100,
  action: null,
  cost: 0,
  dividend: 0,
  shares: 0,
  cash: 0,
  equity: 0,
  buyAndHoldEquity: 0,
  ...fields,
});

/** Buys 10 shares at 100, sells at 110, buys again at 100 and is still holding at 90. */
const TWO_TRIPS: LedgerRow[] = [
  row("2026-01-05", {
    action: "BUY",
    cost: 20,
    shares: 10,
    cash: 0,
    equity: 1000,
  }),
  row("2026-01-06", { close: 105, shares: 10, equity: 1050 }),
  row("2026-01-07", {
    close: 110,
    action: "SELL",
    cost: 30,
    cash: 1070,
    equity: 1070,
  }),
  row("2026-02-02", {
    action: "BUY",
    cost: 20,
    shares: 10,
    cash: 50,
    equity: 1050,
  }),
  row("2026-02-03", { close: 90, shares: 10, cash: 50, equity: 950 }),
];

const demoLedger = parseLedger(
  readFileSync(
    path.join(__dirname, "..", "fixtures", "demo", "ledger.csv"),
    "utf8",
  ),
);

describe("dailyReturns", () => {
  it("measures the first day against the starting cash", () => {
    const returns = dailyReturns([990, 1089], 1000);
    expect(returns[0]).toBeCloseTo(-0.01, 10);
    expect(returns[1]).toBeCloseTo(0.1, 10);
  });
});

describe("roundTrips", () => {
  it("pairs each purchase with the sale after it, fees included", () => {
    const [first] = roundTrips(TWO_TRIPS);
    // Cash before the purchase was 0 + 10 × 100 + 20 = 1020. After the sale it is 1070.
    expect(first).toMatchObject({
      entryDate: "2026-01-05",
      exitDate: "2026-01-07",
      entryPrice: 100,
      exitPrice: 110,
      shares: 10,
      days: 2,
      pnl: 50,
    });
    expect(first?.returnRate).toBeCloseTo(50 / 1020, 10);
  });

  it("values a position still held at the latest close", () => {
    const open = roundTrips(TWO_TRIPS).at(-1);
    // Cash before the purchase was 50 + 1000 + 20 = 1070. Equity is now 950.
    expect(open).toMatchObject({ exitDate: null, exitPrice: 90, pnl: -120 });
  });

  it("adds up to the account's profit on real strategy output", () => {
    const trips = roundTrips(demoLedger);
    const profit = trips.reduce((total, trip) => total + trip.pnl, 0);
    expect(trips.length).toBeGreaterThan(2);
    expect(profit).toBeCloseTo((demoLedger.at(-1)?.equity ?? 0) - 100_000, 1);
  });

  it("is empty for an empty ledger", () => {
    expect(roundTrips([])).toEqual([]);
  });
});

describe("tradeStats", () => {
  it("counts closed round trips only", () => {
    expect(tradeStats(roundTrips(TWO_TRIPS))).toMatchObject({
      closed: 1,
      wins: 1,
      losses: 0,
      winRate: 1,
      averageWin: 50,
      averageLoss: null,
      profitFactor: null,
      expectancy: 50,
      averageDays: 2,
    });
  });

  it("divides money won by money lost", () => {
    const trip = (pnl: number) => ({
      entryDate: "2026-01-05" as IsoDate,
      exitDate: "2026-01-06" as IsoDate,
      entryPrice: 100,
      exitPrice: 100,
      shares: 1,
      days: 4,
      pnl,
      returnRate: pnl / 1000,
    });
    expect(tradeStats([trip(300), trip(100), trip(-100)])).toMatchObject({
      winRate: 2 / 3,
      averageWin: 200,
      averageLoss: -100,
      winLossRatio: 2,
      profitFactor: 4,
      expectancy: 100,
    });
  });

  it("has nothing to report before the first sale", () => {
    expect(tradeStats([])).toMatchObject({ closed: 0, winRate: null });
  });
});

describe("riskStats", () => {
  it("returns null before the paper account has a row", () => {
    expect(riskStats([], 1000)).toBeNull();
  });

  it("leaves yearly figures out of a short record", () => {
    const stats = riskStats(TWO_TRIPS, 1020);
    expect(TWO_TRIPS.length).toBeLessThan(MIN_DAYS_TO_ANNUALIZE);
    expect(stats).toMatchObject({
      days: 5,
      annualizedReturn: null,
      sharpe: null,
      calmar: null,
      totalCosts: 70,
      exposure: 4 / 5,
      longestDrawdownDays: 2,
    });
    expect(stats?.maxDrawdown).toBeCloseTo(950 / 1070 - 1, 10);
  });

  it("agrees with summarize() on the deepest drawdown", () => {
    const stats = riskStats(demoLedger, 100_000);
    expect(stats?.maxDrawdown).toBe(
      summarize(demoLedger, 100_000)?.maxDrawdown,
    );
    expect(stats?.sharpe).not.toBeNull();
  });

  it("gives a steady climb a positive Sharpe ratio and no drawdown", () => {
    const ledger = Array.from({ length: 80 }, (_, i) =>
      row(`2026-01-${String((i % 28) + 1).padStart(2, "0")}`, {
        shares: 1,
        // Alternates +1% and +0.5% so the standard deviation is not zero.
        equity: 1000 * 1.01 ** Math.ceil(i / 2) * 1.005 ** Math.floor(i / 2),
      }),
    );
    const stats = riskStats(ledger, 1000);
    expect(stats?.maxDrawdown).toBe(0);
    expect(stats?.longestDrawdownDays).toBe(0);
    expect(stats?.sharpe).toBeGreaterThan(0);
    expect(stats?.calmar).toBeNull();
  });
});

describe("monthlyReturns", () => {
  it("measures each month from the last day of the month before", () => {
    const months = monthlyReturns(
      TWO_TRIPS.map((r) => ({ ...r, buyAndHoldEquity: r.equity })),
      1020,
    );
    expect(months.map((m) => m.month)).toEqual(["2026-01", "2026-02"]);
    expect(months[0]?.account).toBeCloseTo(1070 / 1020 - 1, 10);
    expect(months[1]?.account).toBeCloseTo(950 / 1070 - 1, 10);
  });

  it("compounds back to the total return", () => {
    const total = monthlyReturns(demoLedger, 100_000).reduce(
      (growth, month) => growth * (1 + month.account),
      1,
    );
    expect(total).toBeCloseTo((demoLedger.at(-1)?.equity ?? 0) / 100_000, 10);
  });
});

describe("byYear", () => {
  it("puts each month in its column and compounds the year", () => {
    const [newest, oldest] = byYear([
      { month: "2025-12", value: 0.1 },
      { month: "2026-01", value: 0.1 },
      { month: "2026-03", value: -0.5 },
    ]);
    expect(newest?.year).toBe("2026");
    expect(newest?.months.slice(0, 4)).toEqual([0.1, null, -0.5, null]);
    expect(newest?.total).toBeCloseTo(1.1 * 0.5 - 1, 10);
    expect(oldest?.months[11]).toBe(0.1);
  });
});
