import { RULE } from "./rule";

/**
 * One paper-traded strategy. The overview page lists each entry (see pipeline.ts),
 * and each entry gets its own pages under /strategies/<id>.
 */
export type Strategy = {
  /** Used in the URL. Lower-case letters, digits and hyphens. */
  id: string;
  name: string;
  /** One sentence for the card on the overview page. */
  summary: string;
  /** Where its three CSV files are, relative to the data folder. "" is the folder itself. */
  folder: string;
  rule: typeof RULE;
  /** What the backtest said before the paper account started. The live record is compared against it. */
  backtest: {
    period: string;
    annualizedReturn: number;
    /** The same period, buying on the first day and holding. */
    holdAnnualizedReturn: number;
    sharpe: number;
    maxDrawdown: number;
  };
};

export const STRATEGIES: readonly Strategy[] = [
  {
    id: "0050-volume",
    name: "0050 量能規則",
    summary: `平常持有 0050。成交量超過前 ${RULE.lookback} 個交易日均量的 ${RULE.multiple} 倍，隔天收盤賣出，空手 ${RULE.daysOut} 個交易日後買回。`,
    folder: "",
    rule: RULE,
    // From the table in the README at the repo root.
    backtest: {
      period: "2015 到 2026 年",
      annualizedReturn: 0.115,
      holdAnnualizedReturn: 0.194,
      sharpe: 0.82,
      maxDrawdown: -0.296,
    },
  },
];

export function findStrategy(id: string): Strategy | undefined {
  return STRATEGIES.find((strategy) => strategy.id === id);
}
