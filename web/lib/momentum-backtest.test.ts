import { describe, expect, it } from "vitest";
import { yearlyReturns } from "./momentum-backtest";

describe("yearlyReturns", () => {
  it("measures each year from the last close of the year before", () => {
    const rows = [
      { date: "2019-10-02", value: 110 },
      { date: "2019-12-31", value: 120 },
      { date: "2020-06-30", value: 90 },
      { date: "2020-12-31", value: 150 },
      { date: "2021-01-04", value: 135 },
    ];
    const result = yearlyReturns(rows, 100);
    expect(result.map((row) => row.year)).toEqual(["2019", "2020", "2021"]);
    expect(result[0]?.value).toBeCloseTo(0.2);
    expect(result[1]?.value).toBeCloseTo(0.25);
    expect(result[2]?.value).toBeCloseTo(-0.1);
  });

  it("returns nothing for no rows", () => {
    expect(yearlyReturns([], 100)).toEqual([]);
  });
});
