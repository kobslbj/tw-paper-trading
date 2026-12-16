import type { DecisionRow, IsoDate, LedgerRow, PriceRow } from "./types";

/**
 * Everything in this file turns text into typed rows. A value that does not
 * look right throws, so a broken file stops the build and never reaches a chart.
 */

type RawRow = { line: number; cells: Record<string, string> };

/** Split CSV text into rows keyed by the header. An empty file gives no rows. */
export function parseCsv(text: string, file: string): RawRow[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const [headerLine, ...body] = lines;
  if (headerLine === undefined) return [];
  if (text.includes('"')) {
    throw new Error(`${file}: quoted fields are not supported`);
  }
  const header = headerLine.split(",");
  return body.map((line, i) => {
    const values = line.split(",");
    if (values.length !== header.length) {
      throw new Error(
        `${file} line ${i + 2}: expected ${header.length} columns, found ${values.length}`,
      );
    }
    const cells: Record<string, string> = {};
    header.forEach((name, column) => {
      cells[name] = values[column] ?? "";
    });
    return { line: i + 2, cells };
  });
}

/** Reads one named cell of a row and reports the file and line when it is wrong. */
function reader(file: string, row: RawRow) {
  const fail = (column: string, expected: string): never => {
    throw new Error(
      `${file} line ${row.line}: column "${column}" should be ${expected}, found "${row.cells[column]}"`,
    );
  };
  const text = (column: string): string => {
    const value = row.cells[column];
    if (value === undefined) {
      throw new Error(`${file}: missing column "${column}"`);
    }
    return value;
  };
  const number = (column: string): number => {
    const value = text(column);
    const parsed = Number(value);
    return value === "" || !Number.isFinite(parsed)
      ? fail(column, "a number")
      : parsed;
  };
  return {
    text,
    number,
    /** For a column that older files do not have. */
    numberOr: (column: string, fallback: number): number =>
      row.cells[column] === undefined ? fallback : number(column),
    numberOrNull: (column: string): number | null =>
      text(column) === "" ? null : number(column),
    date: (column: string): IsoDate => {
      const value = text(column);
      return isIsoDate(value) ? value : fail(column, "a date like 2026-12-07");
    },
    // pandas writes Python booleans as True and False.
    boolean: (column: string): boolean => {
      const value = text(column);
      if (value === "True") return true;
      if (value === "False") return false;
      return fail(column, "True or False");
    },
    action: (column: string): LedgerRow["action"] => {
      const value = text(column);
      if (value === "") return null;
      if (value === "BUY" || value === "SELL") return value;
      return fail(column, "BUY, SELL or empty");
    },
  };
}

function isIsoDate(value: string): value is IsoDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function parsePrices(text: string, file = "prices.csv"): PriceRow[] {
  return parseCsv(text, file).map((row) => {
    const cell = reader(file, row);
    return {
      date: cell.date("date"),
      close: cell.number("close"),
      volume: cell.number("volume"),
    };
  });
}

export function parseDecisions(
  text: string,
  file = "decisions.csv",
): DecisionRow[] {
  return parseCsv(text, file).map((row) => {
    const cell = reader(file, row);
    return {
      recordedAt: cell.text("recorded_at"),
      asOf: cell.date("as_of"),
      close: cell.number("close"),
      volume: cell.number("volume"),
      volumeRatio: cell.numberOrNull("volume_ratio"),
      hit: cell.boolean("hit"),
      holdAfterNextClose: cell.boolean("hold_after_next_close"),
    };
  });
}

export function parseLedger(text: string, file = "ledger.csv"): LedgerRow[] {
  return parseCsv(text, file).map((row) => {
    const cell = reader(file, row);
    return {
      date: cell.date("date"),
      close: cell.number("close"),
      action: cell.action("action"),
      cost: cell.number("cost"),
      dividend: cell.numberOr("dividend", 0),
      shares: cell.number("shares"),
      cash: cell.number("cash"),
      equity: cell.number("equity"),
      buyAndHoldEquity: cell.number("buy_and_hold_equity"),
    };
  });
}
