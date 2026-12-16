/** A calendar day written as YYYY-MM-DD. Only `parseIsoDate` creates one. */
export type IsoDate = string & { readonly __brand: "IsoDate" };

/** One row of data/prices_0050.csv. */
export type PriceRow = {
  date: IsoDate;
  close: number;
  volume: number;
};

/** One row of data/decisions.csv: what was written down after the close of `asOf`. */
export type DecisionRow = {
  recordedAt: string;
  asOf: IsoDate;
  close: number;
  volume: number;
  /** null while there are fewer than 20 earlier days to average. */
  volumeRatio: number | null;
  hit: boolean;
  holdAfterNextClose: boolean;
};

/** One row of data/ledger.csv: the paper account after the close of `date`. */
export type LedgerRow = {
  date: IsoDate;
  close: number;
  action: "BUY" | "SELL" | null;
  cost: number;
  /** Cash dividend received that day, in NT$. 0 on most days. */
  dividend: number;
  shares: number;
  cash: number;
  equity: number;
  buyAndHoldEquity: number;
};

/** Everything the pages read, already parsed. */
export type DashboardData = {
  prices: PriceRow[];
  decisions: DecisionRow[];
  ledger: LedgerRow[];
  /** True when the files came from DATA_DIR instead of ../data. */
  isDemo: boolean;
};
