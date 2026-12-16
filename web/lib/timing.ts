import type { DecisionRow, IsoDate } from "./types";

/** The Taiwan market closes at 13:30 Taipei time. A decision has to be written before the close it is for. */
const CLOSE_TIME = "T13:30:00+08:00";

/** The first trading day after `asOf`. Until its price row exists, the next weekday is assumed. */
function nextTradingDay(asOf: IsoDate, tradingDays: IsoDate[]): string {
  const known = tradingDays.find((day) => day > asOf);
  if (known !== undefined) return known;
  const day = new Date(`${asOf}T00:00:00Z`);
  do {
    day.setUTCDate(day.getUTCDate() + 1);
  } while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
  return day.toISOString().slice(0, 10);
}

/**
 * True when the decision was written at or after the close it was meant to
 * come before. Such a row proves nothing: the result was already known.
 * `tradingDays` are the dates in the price file, oldest first.
 */
export function wasRecordedLate(
  decision: Pick<DecisionRow, "asOf" | "recordedAt">,
  tradingDays: IsoDate[],
): boolean {
  const deadline = `${nextTradingDay(decision.asOf, tradingDays)}${CLOSE_TIME}`;
  return Date.parse(decision.recordedAt) >= Date.parse(deadline);
}
