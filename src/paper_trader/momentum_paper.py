"""Paper trading of the intraday-momentum rule. Runs on the owner's machine, not on GitHub.

The price history is not in this repository, so the signal cannot be worked
out by the scheduled job. Instead:

1. On the first trading day after a quarter ends, bring local/formo_prices.csv
   up to date and run, from the repo root:
       uv run python -m paper_trader.momentum_paper
2. Commit and push data/intraday-momentum/ before the next day's close.

The run appends the 20 names to hold to targets.csv, with the time it was
written. That file is only ever appended to, and the commit time shows the
names were chosen before the trade. The trade is assumed at the close of the
second trading day after the quarter's last day. A decision written at or
after that close is marked late and does not count.

Every run also rebuilds ledger.csv from the decisions in targets.csv, with the
same accounting as the backtest. Only account values are written, no prices.
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from .backtest_momentum import load_prices
from .momentum import CONFIG, MomentumConfig, intraday_signal, pick, quarter_ends, simulate

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / "data" / "intraday-momentum"
FIRST_SIGNAL_DAY = pd.Timestamp("2026-12-31")     # paper trading starts with the quarter that ends here
CLOSE = "13:30:00+08:00"
TARGET_COLUMNS = ["signal_day", "trade_day", "stock", "signal", "recorded_at", "late"]


def trade_day_after(days: pd.DatetimeIndex, signal_day: pd.Timestamp, lag: int) -> pd.Timestamp | None:
    """The `lag`-th trading day after `signal_day`, once the price table reaches it."""
    later = days[days > signal_day]
    return later[lag - 1] if len(later) >= lag else None


def expected_trade_day(days: pd.DatetimeIndex, signal_day: pd.Timestamp, lag: int) -> pd.Timestamp:
    """The trade day if the table reaches it; otherwise the remaining days are counted as weekdays.

    An exchange holiday in that gap makes the guess one day early, which marks
    an on-time decision as late at worst. It never excuses a late one.
    """
    later = days[days > signal_day]
    if len(later) >= lag:
        return later[lag - 1]
    start = later[-1] if len(later) else signal_day
    return pd.bdate_range(start + pd.Timedelta(days=1), periods=lag - len(later))[-1]


def new_targets(open_: pd.DataFrame, close: pd.DataFrame, written: set[pd.Timestamp], cfg: MomentumConfig, now: pd.Timestamp) -> pd.DataFrame:
    """Decisions for finished quarters from FIRST_SIGNAL_DAY on that are not written yet."""
    out = []
    for day in quarter_ends(close.index):
        if day < FIRST_SIGNAL_DAY or day in written:
            continue
        signal = intraday_signal(open_, close, day, cfg.lookback)
        names = pick(signal, cfg.holdings)
        if len(names) < cfg.holdings:
            raise SystemExit(f"only {len(names)} stocks have {cfg.lookback} days of history on {day.date()}")
        trade_day = expected_trade_day(close.index, day, cfg.trade_lag)
        late = now >= pd.Timestamp(f"{trade_day.date()}T{CLOSE}")
        out += [(day.date().isoformat(), trade_day.date().isoformat(), s, round(float(signal[s]), 6), now.isoformat(timespec="seconds"), late) for s in names]
    return pd.DataFrame(out, columns=TARGET_COLUMNS)


def build_ledger(targets: pd.DataFrame, adj_open: pd.DataFrame, adj_close: pd.DataFrame, cfg: MomentumConfig) -> pd.DataFrame:
    """The account's value after each close since its first trade, and that of holding the whole universe from the same day."""
    by_day = {pd.Timestamp(day): list(group["stock"]) for day, group in targets.groupby("trade_day")}
    by_day = {day: names for day, names in by_day.items() if day in adj_close.index}
    if not by_day:
        return pd.DataFrame(columns=["date", "equity", "universe_hold_equity"])
    start = min(by_day)
    account = simulate(by_day, adj_open, adj_close, cfg, start=start)
    listed = [s for s in adj_close.columns if pd.notna(adj_close.loc[start, s])]
    hold = simulate({start: listed}, adj_open, adj_close, cfg, start=start)
    return pd.DataFrame({"date": account.equity.index.date, "equity": account.equity.round(2).to_numpy(), "universe_hold_equity": hold.equity.round(2).to_numpy()})


def main() -> None:
    open_, close, adj_open, adj_close = load_prices(CONFIG)
    path = FOLDER / "targets.csv"
    targets = pd.read_csv(path, dtype={"stock": str}) if path.exists() else pd.DataFrame(columns=TARGET_COLUMNS)
    added = new_targets(open_, close, set(pd.to_datetime(targets["signal_day"])), CONFIG, pd.Timestamp.now(tz="Asia/Taipei"))
    if len(added):
        targets = pd.concat([targets, added]) if len(targets) else added
        targets.to_csv(path, index=False)
        for day, group in added.groupby("signal_day"):
            print(f"quarter ending {day}: wrote {len(group)} names, trade at the close of {group['trade_day'].iloc[0]}" + ("  LATE: does not count" if group["late"].iloc[0] else ""))
    else:
        print(f"no new decision. Prices reach {close.index[-1].date()}; the first signal day is {FIRST_SIGNAL_DAY.date()} and needs a later trading day in the file.")
    ledger = build_ledger(targets, adj_open, adj_close, CONFIG)
    if len(ledger):
        ledger.to_csv(FOLDER / "ledger.csv", index=False)
    print(f"ledger: {len(ledger)} days")


if __name__ == "__main__":
    main()
