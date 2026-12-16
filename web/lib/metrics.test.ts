import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDecisions, parsePrices } from "./csv";
import {
  drawdowns,
  summarize,
  summarizePortfolio,
  volumeSignals,
} from "./metrics";
import type { IsoDate, LedgerRow, PriceRow } from "./types";

const day = (n: number) => `2026-01-${String(n).padStart(2, "0")}` as IsoDate;

const pricesWithVolumes = (volumes: number[]): PriceRow[] =>
  volumes.map((volume, i) => ({ date: day(i + 1), close: 100, volume }));

const ledgerRow = (n: number, row: Partial<LedgerRow>): LedgerRow => ({
  date: day(n),
  close: 100,
  action: null,
  cost: 0,
  dividend: 0,
  shares: 0,
  cash: 0,
  equity: 0,
  buyAndHoldEquity: 0,
  ...row,
});

describe("volumeSignals", () => {
  it("divides each volume by the mean of the days before it", () => {
    const signals = volumeSignals(pricesWithVolumes([10, 30, 40, 100]), 2, 2);
    expect(signals.map((s) => s.ratio)).toEqual([null, null, 2, 100 / 35]);
  });

  it("counts a hit only above the multiple, not at it", () => {
    const signals = volumeSignals(pricesWithVolumes([10, 30, 40, 100]), 2, 2);
    expect(signals.map((s) => s.hit)).toEqual([false, false, false, true]);
  });

  it("agrees with every ratio and hit the Python run recorded", () => {
    const read = (name: string) =>
      readFileSync(
        path.join(__dirname, "..", "fixtures", "demo", name),
        "utf8",
      );
    const signals = new Map(
      volumeSignals(parsePrices(read("prices_0050.csv")), 20, 2).map((s) => [
        s.date,
        s,
      ]),
    );
    const decisions = parseDecisions(read("decisions.csv"));
    expect(decisions.length).toBeGreaterThan(100);
    expect(decisions.filter((d) => d.hit).length).toBeGreaterThan(0);
    for (const decision of decisions) {
      const signal = signals.get(decision.asOf);
      expect(signal?.ratio).toBeCloseTo(decision.volumeRatio ?? Number.NaN, 2);
      expect(signal?.hit).toBe(decision.hit);
    }
  });
});

describe("drawdowns", () => {
  it("measures each value against the highest value before it", () => {
    const result = drawdowns([100, 110, 99, 121, 60.5]);
    [0, 0, -0.1, 0, -0.5].forEach((expected, i) => {
      expect(result[i]).toBeCloseTo(expected, 10);
    });
  });

  it("returns nothing for no values", () => {
    expect(drawdowns([])).toEqual([]);
  });
});

describe("summarize", () => {
  it("returns null before the paper account has a row", () => {
    expect(summarize([], 100_000)).toBeNull();
  });

  it("describes an account that is one day old", () => {
    const summary = summarize(
      [
        ledgerRow(1, {
          action: "BUY",
          shares: 1113,
          cash: 77.55,
          equity: 99_858,
          buyAndHoldEquity: 99_858,
        }),
      ],
      100_000,
    );
    expect(summary).toMatchObject({
      asOf: day(1),
      days: 1,
      equity: 99_858,
      gap: 0,
      trades: 1,
      shareOfDaysInCash: 0,
      maxDrawdown: 0,
      shares: 1113,
    });
    expect(summary?.totalReturn).toBeCloseTo(-0.00142, 10);
  });

  it("compares the account with buy-and-hold after a sale", () => {
    const summary = summarize(
      [
        ledgerRow(1, {
          action: "BUY",
          shares: 1000,
          equity: 100_000,
          buyAndHoldEquity: 100_000,
        }),
        ledgerRow(2, {
          shares: 1000,
          equity: 110_000,
          buyAndHoldEquity: 110_000,
        }),
        ledgerRow(3, {
          action: "SELL",
          cash: 99_000,
          equity: 99_000,
          buyAndHoldEquity: 99_500,
        }),
        ledgerRow(4, {
          cash: 99_000,
          equity: 99_000,
          buyAndHoldEquity: 120_000,
        }),
      ],
      100_000,
    );
    expect(summary).toMatchObject({
      asOf: day(4),
      days: 4,
      equity: 99_000,
      buyAndHoldEquity: 120_000,
      gap: -21_000,
      trades: 2,
      shareOfDaysInCash: 0.5,
      shares: 0,
      cash: 99_000,
    });
    expect(summary?.totalReturn).toBeCloseTo(-0.01, 10);
    expect(summary?.buyAndHoldReturn).toBeCloseTo(0.2, 10);
    expect(summary?.gapInReturn).toBeCloseTo(-0.21, 10);
    expect(summary?.maxDrawdown).toBeCloseTo(-0.1, 10);
  });
});

describe("summarizePortfolio", () => {
  const started = (n: number, equity: number, buyAndHoldEquity: number) =>
    summarize(
      [ledgerRow(n, { action: "BUY", shares: 10, equity, buyAndHoldEquity })],
      100_000,
    );

  it("counts a strategy that has not started as its starting cash", () => {
    const portfolio = summarizePortfolio([
      { initialCash: 100_000, summary: started(3, 110_000, 104_000) },
      { initialCash: 50_000, summary: null },
    ]);
    expect(portfolio).toMatchObject({
      strategies: 2,
      started: 1,
      initialCash: 150_000,
      equity: 160_000,
      gap: 6_000,
      trades: 1,
      asOf: day(3),
    });
    expect(portfolio.totalReturn).toBeCloseTo(10_000 / 150_000, 10);
  });

  it("takes the latest date and adds the gaps of every started strategy", () => {
    const portfolio = summarizePortfolio([
      { initialCash: 100_000, summary: started(2, 90_000, 95_000) },
      { initialCash: 100_000, summary: started(5, 103_000, 101_000) },
    ]);
    expect(portfolio).toMatchObject({ gap: -3_000, trades: 2, asOf: day(5) });
  });

  it("is flat when nothing has started", () => {
    expect(
      summarizePortfolio([{ initialCash: 100_000, summary: null }]),
    ).toMatchObject({
      started: 0,
      equity: 100_000,
      totalReturn: 0,
      asOf: null,
    });
    expect(summarizePortfolio([]).totalReturn).toBe(0);
  });
});
