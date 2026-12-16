import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDecisions, parseLedger, parsePrices } from "./csv";

const fixture = (folder: string, name: string) =>
  readFileSync(path.join(__dirname, "..", "fixtures", folder, name), "utf8");

describe("parsePrices", () => {
  it("reads the volume that pandas writes with a trailing .0", () => {
    const rows = parsePrices(
      "date,volume,close\n2026-12-04,100787564.0,96.4\n",
    );
    expect(rows).toEqual([
      { date: "2026-12-04", volume: 100787564, close: 96.4 },
    ]);
  });

  it("names the file and line of a value that is not a number", () => {
    const text = "date,volume,close\n2026-12-03,1,99.2\n2026-12-04,2,n/a\n";
    expect(() => parsePrices(text, "prices_0050.csv")).toThrow(
      /prices_0050\.csv line 3.*"close"/,
    );
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    expect(() => parsePrices("date,volume,close\n2026/12/04,1,96.4\n")).toThrow(
      /"date"/,
    );
  });

  it("rejects a row with a missing cell", () => {
    expect(() => parsePrices("date,volume,close\n2026-12-04,1\n")).toThrow(
      /expected 3 columns, found 2/,
    );
  });

  it("rejects a file without the expected column", () => {
    expect(() => parsePrices("date,volume\n2026-12-04,1\n")).toThrow(
      /missing column "close"/,
    );
  });
});

describe("parseDecisions", () => {
  const header =
    "recorded_at,as_of,close,volume,volume_ratio,hit,hold_after_next_close\n";

  it("reads the row the first real run wrote", () => {
    const rows = parseDecisions(
      `${header}2026-12-06T16:21:44+08:00,2026-12-04,96.4,100787564,0.326,False,True\n`,
    );
    expect(rows).toEqual([
      {
        recordedAt: "2026-12-06T16:21:44+08:00",
        asOf: "2026-12-04",
        close: 96.4,
        volume: 100787564,
        volumeRatio: 0.326,
        hit: false,
        holdAfterNextClose: true,
      },
    ]);
  });

  it("keeps an empty volume ratio as null, not zero", () => {
    const rows = parseDecisions(
      `${header}2026-09-02T17:30:00+08:00,2026-09-02,106.8,67681102,,False,True\n`,
    );
    expect(rows[0]?.volumeRatio).toBeNull();
  });

  it("rejects a boolean that pandas would not write", () => {
    expect(() =>
      parseDecisions(
        `${header}2026-12-06T16:21:44+08:00,2026-12-04,96.4,1,0.3,false,True\n`,
      ),
    ).toThrow(/"hit"/);
  });
});

describe("parseLedger", () => {
  it("returns no rows for the one-newline file written before the start date", () => {
    expect(parseLedger("\n")).toEqual([]);
  });

  it("returns no rows for a file that only has a header", () => {
    expect(
      parseLedger(
        "date,close,action,cost,shares,cash,equity,buy_and_hold_equity\n",
      ),
    ).toEqual([]);
  });

  it("reads a trade row and a quiet row", () => {
    const rows = parseLedger(fixture("first-days", "ledger.csv"));
    expect(rows).toEqual([
      {
        date: "2026-04-13",
        close: 89.65,
        action: "BUY",
        cost: 142,
        dividend: 0,
        shares: 1113,
        cash: 77.55,
        equity: 99858,
        buyAndHoldEquity: 99858,
      },
      {
        date: "2026-04-14",
        close: 89.93,
        action: null,
        cost: 0,
        dividend: 0,
        shares: 1113,
        cash: 77.55,
        equity: 100169.64,
        buyAndHoldEquity: 100169.64,
      },
    ]);
  });

  it("reads a file written before the dividend column existed", () => {
    const [row] = parseLedger(
      "date,close,action,cost,shares,cash,equity,buy_and_hold_equity\n2026-04-13,89.65,,0,0,1,1,1\n",
    );
    expect(row?.dividend).toBe(0);
  });

  it("rejects an action other than BUY or SELL", () => {
    expect(() =>
      parseLedger(
        "date,close,action,cost,shares,cash,equity,buy_and_hold_equity\n2026-04-13,89.65,HOLD,0,0,1,1,1\n",
      ),
    ).toThrow(/"action"/);
  });
});
