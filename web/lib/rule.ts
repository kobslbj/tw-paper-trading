// The same numbers as src/paper_trader/config.py. The Python file is the one
// the daily run uses; this copy only labels and scales what the page draws.
export const RULE = {
  stockNo: "0050",
  multiple: 2,
  lookback: 20,
  daysOut: 5,
  startDate: "2026-12-07",
  initialCash: 100_000,
  feeRate: 0.001425,
  minFee: 20,
  sellTaxRate: 0.001,
} as const;
