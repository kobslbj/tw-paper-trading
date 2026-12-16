import { readFileSync } from "node:fs";
import path from "node:path";
import { parseDecisions, parseLedger, parsePrices } from "./csv";
import type { Strategy } from "./strategies";
import type { DashboardData } from "./types";

/**
 * Read the three CSV files the daily run writes for one strategy. This runs
 * on the server while the pages are built, never in the browser.
 *
 * Set DATA_DIR to draw another data folder, for example `fixtures/demo`.
 */
export function loadData(strategy: Strategy): DashboardData {
  const override = process.env.DATA_DIR;
  // The comment tells the bundler not to follow this path. Without it the
  // build warns that it cannot tell which files the folder will contain.
  const dir = path.resolve(
    /* turbopackIgnore: true */ override ?? path.join("..", "data"),
    strategy.folder,
  );
  const read = (name: string) => {
    const file = path.join(dir, name);
    return { text: readFileSync(file, "utf8"), file };
  };
  const prices = read(`prices_${strategy.rule.stockNo}.csv`);
  const decisions = read("decisions.csv");
  const ledger = read("ledger.csv");
  return {
    prices: parsePrices(prices.text, prices.file),
    decisions: parseDecisions(decisions.text, decisions.file),
    ledger: parseLedger(ledger.text, ledger.file),
    isDemo: override !== undefined,
  };
}
