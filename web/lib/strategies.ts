import { RULE } from "./rule";

/**
 * One paper-traded strategy. The overview page draws a card for each entry,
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
};

export const STRATEGIES: readonly Strategy[] = [
  {
    id: "0050-volume",
    name: "0050 量能規則",
    summary: `平常持有 0050。成交量超過前 ${RULE.lookback} 個交易日均量的 ${RULE.multiple} 倍，隔天收盤賣出，空手 ${RULE.daysOut} 個交易日後買回。`,
    folder: "",
    rule: RULE,
  },
];

export function findStrategy(id: string): Strategy | undefined {
  return STRATEGIES.find((strategy) => strategy.id === id);
}
