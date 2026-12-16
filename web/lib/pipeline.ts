import { BACKTESTS, loadBacktest } from "./backtests";
import { loadData } from "./load";
import { type AccountSummary, summarize } from "./metrics";
import {
  loadMomentumBacktest,
  MOMENTUM_ID,
  MOMENTUM_NAME,
} from "./momentum-backtest";
import { STRATEGIES } from "./strategies";

/**
 * How far a strategy has got. Every strategy on the site is at exactly one
 * stage, and the overview page is a list of strategies by stage.
 *
 * - paper: decisions are being written down every day, before the result.
 * - passed: its backtest met the failure conditions set beforehand. Not paper traded yet.
 * - failed: its backtest did not meet them. Kept on the site, never retuned.
 * - unjudged: a backtest exists, but no failure conditions were set before it ran.
 */
export type Stage = "paper" | "passed" | "failed" | "unjudged";

const STAGE_LABEL: Record<Stage, string> = {
  paper: "模擬交易中",
  passed: "回測通過",
  failed: "回測未通過",
  unjudged: "只有回測",
};

export const stageLabel = (stage: Stage) => STAGE_LABEL[stage];

export type PipelineEntry = {
  id: string;
  name: string;
  summary: string;
  href: string;
  stage: Stage;
  /** Null when the numbers are known to be wrong and are waiting to be worked out again. */
  backtest: {
    period: string;
    annualizedReturn: number;
    sharpe: number;
    maxDrawdown: number;
    /** Annualized return minus that of buying the same stocks and holding them. Negative means the rule lost to doing nothing. */
    versusHold: number;
  } | null;
  /** The paper account so far. Null before its first day, and for a strategy that is not paper traded. */
  paper: AccountSummary | null;
};

const years = (from: string, to: string) =>
  `${from.slice(0, 4)} 到 ${to.slice(0, 4)} 年`;

/** Every strategy on the site: paper traded first, then by how far it got. */
export function loadPipeline(): PipelineEntry[] {
  const paper: PipelineEntry[] = STRATEGIES.map((strategy) => {
    const { ledger } = loadData(strategy);
    return {
      id: strategy.id,
      name: strategy.name,
      summary: strategy.summary,
      href: `/strategies/${strategy.id}`,
      stage: "paper",
      backtest: {
        period: strategy.backtest.period,
        annualizedReturn: strategy.backtest.annualizedReturn,
        sharpe: strategy.backtest.sharpe,
        maxDrawdown: strategy.backtest.maxDrawdown,
        versusHold:
          strategy.backtest.annualizedReturn -
          strategy.backtest.holdAnnualizedReturn,
      },
      paper: summarize(ledger, strategy.rule.initialCash),
    };
  });

  const momentum = loadMomentumBacktest().summary;
  const rule = momentum.runs.strategy;
  const momentumEntry: PipelineEntry = {
    id: MOMENTUM_ID,
    name: MOMENTUM_NAME,
    summary: `每季從 ${momentum.universe.stocks} 檔裡挑過去 ${momentum.config.lookback} 個交易日「開盤到收盤」報酬加總最高的 ${momentum.config.holdings} 檔，等權重持有。`,
    href: `/backtests/${MOMENTUM_ID}`,
    stage: momentum.passed ? "passed" : "failed",
    backtest: {
      period: years(momentum.period.from, momentum.period.to),
      annualizedReturn: rule.annualized_return,
      sharpe: rule.sharpe,
      maxDrawdown: rule.max_drawdown,
      versusHold:
        rule.annualized_return - momentum.runs.universe_hold.annualized_return,
    },
    paper: null,
  };

  const others: PipelineEntry[] = BACKTESTS.map((ref) => {
    const { summary } = loadBacktest(ref);
    return {
      id: ref.id,
      name: summary.name,
      summary: `${summary.rule.buy}時買進，${summary.rule.sell}時賣出，最多同時持有 ${summary.simulation.maxPositions} 檔。`,
      href: `/backtests/${ref.id}`,
      stage: "unjudged",
      // Its adjusted prices miss six capital reductions, so its returns and
      // the buy-and-hold it is compared with are both wrong. Show no number
      // until the backtest is run again.
      backtest: null,
      paper: null,
    };
  });

  return [...paper, momentumEntry, ...others];
}
