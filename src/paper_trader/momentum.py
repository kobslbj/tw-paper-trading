"""Quarterly momentum on a basket of stocks: the rule and a backtest of it.

Every number below was fixed on 2026-12-16, before the backtest was first run.
They are not to be tuned afterwards; a failed backtest stays failed.

All price tables are wide: one row per trading day, one column per stock, NaN
where a stock did not trade. Functions that decide something on day t read
rows up to t only (tests/test_momentum.py checks this).
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class MomentumConfig:
    lookback: int = 120                 # trading days of history a stock needs, and the signal uses
    holdings: int = 20                  # stocks held, equal weight, long only
    trade_lag: int = 2                  # trade at the close this many trading days after the quarter's last day
    skip_after_listing: int = 5         # a newly listed stock's first trading days are not used: no price limit yet
    initial_cash: int = 1_000_000       # NT$
    fee_rate: float = 0.001425          # broker fee, each side
    min_fee: int = 20                   # NT$ per order
    sell_tax_rate: float = 0.003        # securities transaction tax on shares, sell side
    etf_sell_tax_rate: float = 0.001    # the same tax for an ETF such as 0050


CONFIG = MomentumConfig()


def intraday_signal(open_: pd.DataFrame, close: pd.DataFrame, day: pd.Timestamp, lookback: int) -> pd.Series:
    """Sum of ln(close / open) over each stock's latest `lookback` trading days up to `day`.

    Open and close of the same day are in the same share units, so unadjusted prices are right here.
    A stock with fewer than `lookback` days of history, or with no price on `day`, gets NaN.
    """
    log_return = np.log(close.loc[:day] / open_.loc[:day])
    return _sum_of_latest(log_return, lookback)


def total_signal(adj_close: pd.DataFrame, day: pd.Timestamp, lookback: int) -> pd.Series:
    """Ordinary momentum: ln of the adjusted close on `day` over the adjusted close `lookback` trading days earlier."""
    log_return = np.log(adj_close.loc[:day]).apply(lambda s: s.dropna().diff().reindex(s.index))
    return _sum_of_latest(log_return, lookback)


def _sum_of_latest(values: pd.DataFrame, lookback: int) -> pd.Series:
    def one(column: pd.Series) -> float:
        if pd.isna(column.iloc[-1]):
            return np.nan
        seen = column.dropna()
        return seen.iloc[-lookback:].sum() if len(seen) >= lookback else np.nan
    return values.apply(one)


def pick(signal: pd.Series, n: int) -> list[str]:
    """The `n` stocks with the highest signal. Ties go to the lower stock id, so the answer never depends on column order."""
    ranked = signal.dropna().rename_axis("stock").reset_index(name="signal")
    ranked = ranked.sort_values(["signal", "stock"], ascending=[False, True])
    return list(ranked["stock"].head(n))


def quarter_ends(days: pd.DatetimeIndex) -> list[pd.Timestamp]:
    """Trading days followed by a trading day in a later quarter. The last row never counts: its quarter may not be over."""
    quarter = days.to_period("Q")
    return [days[i] for i in range(len(days) - 1) if quarter[i] != quarter[i + 1]]


def schedule(days: pd.DatetimeIndex, trade_lag: int) -> list[tuple[pd.Timestamp, pd.Timestamp]]:
    """(signal day, trade day) pairs. A pair appears only once its trade day exists."""
    position = {day: i for i, day in enumerate(days)}
    return [(q, days[position[q] + trade_lag]) for q in quarter_ends(days) if position[q] + trade_lag < len(days)]


def apply_capital_reductions(adj_close: pd.DataFrame, reductions: pd.DataFrame) -> pd.DataFrame:
    """Make adjusted closes comparable across a capital reduction.

    A reduction cancels shares, so the price jumps when trading resumes although
    nobody gained anything. `reductions` has one row per event: stock_id,
    resume_date, last_close_before, reference_price. Every adjusted close before
    resume_date is multiplied by reference_price / last_close_before, which puts
    it in the new share units.
    """
    out = adj_close.copy()
    for event in reductions.itertuples(index=False):
        before = out.index < pd.Timestamp(event.resume_date)
        out.loc[before, event.stock_id] *= event.reference_price / event.last_close_before
    return out


def drop_before_listing(table: pd.DataFrame, listing: pd.Series, skip_days: int) -> pd.DataFrame:
    """Blank each stock's rows up to and including its first `skip_days` trading days on the exchange.

    Before its listing a stock may have traded on the emerging board, where the
    opening price means something else and there is no daily price limit. The
    first days after listing have no limit either. `listing` maps stock id to
    listing date; a stock listed before the table starts is left alone.
    """
    out = table.copy()
    for stock, day in listing.dropna().items():
        if stock not in out.columns or pd.Timestamp(day) <= out.index[0]:
            continue
        traded = out.index[(out.index >= pd.Timestamp(day)) & out[stock].notna()]
        cutoff = traded[skip_days - 1] if len(traded) >= skip_days else out.index[-1]
        out.loc[out.index <= cutoff, stock] = np.nan
    return out


def fee(amount: float, cfg: MomentumConfig) -> float:
    return max(round(amount * cfg.fee_rate), cfg.min_fee) if amount > 0 else 0.0


@dataclass
class Result:
    equity: pd.Series                   # NT$ after each close, from the first trade day
    holdings: pd.DataFrame              # one row per (trade day, stock) held after that day's trade
    costs: float                        # fees and tax paid, NT$
    traded: float                       # NT$ bought plus NT$ sold


def simulate(
    targets: dict[pd.Timestamp, list[str]],
    adj_open: pd.DataFrame,
    adj_close: pd.DataFrame,
    cfg: MomentumConfig,
    sell_at_open: bool = False,
    start: pd.Timestamp | None = None,
    sell_tax_rate: float | None = None,
) -> Result:
    """Hold what `targets` says from each trade day on, in equal NT$ amounts, and value the account every close.

    `targets` maps a trade day to the stocks to hold after it. On a trade day the
    account sells what is above its target and then buys what is below, all at
    the close. With `sell_at_open` the selling happens at that day's open
    instead. Positions are NT$ amounts, not share counts: with NT$1,000,000 in
    20 names the rounding to whole shares is small, and adjusted prices make
    share counts meaningless anyway.

    A stock with no price on a day keeps its last value that day.
    """
    tax = cfg.sell_tax_rate if sell_tax_rate is None else sell_tax_rate
    first = min(targets) if start is None else start
    days = adj_close.index[adj_close.index >= first]
    stocks = list(adj_close.columns)
    column = {s: j for j, s in enumerate(stocks)}
    close = adj_close.ffill().to_numpy()
    open_ = adj_open.to_numpy()
    offset = adj_close.index.get_loc(days[0])

    value = np.zeros(len(stocks))
    cash, costs, traded = float(cfg.initial_cash), 0.0, 0.0
    equity, held = [], []

    def sell(amounts: np.ndarray) -> None:
        nonlocal cash, costs, traded
        for j in np.flatnonzero(amounts > 0):
            cost = fee(amounts[j], cfg) + round(amounts[j] * tax)
            value[j] -= amounts[j]
            cash += amounts[j] - cost
            costs += cost
            traded += amounts[j]

    def buy(wanted: np.ndarray) -> None:
        nonlocal cash, costs, traded
        orders = np.flatnonzero(wanted > 0)
        if len(orders) == 0:
            return
        # Leave room for the fees, so that cash never goes below zero.
        budget = cash - sum(fee(wanted[j], cfg) for j in orders)
        scale = min(1.0, max(budget, 0.0) / wanted[orders].sum())
        for j in orders:
            amount = wanted[j] * scale
            cost = fee(amount, cfg)
            value[j] += amount
            cash -= amount + cost
            costs += cost
            traded += amount

    for i, day in enumerate(days):
        row = offset + i
        wanted = targets.get(day)
        moved_to_open = False
        if i > 0:
            previous = close[row - 1]
            if wanted is not None and sell_at_open:
                # Move every position to today's open, sell there, then move what is left to the close.
                at_open = np.where(np.isnan(open_[row]), previous, open_[row])
                value *= np.where(previous > 0, at_open / previous, 1.0)
                keep = np.zeros(len(stocks), dtype=bool)
                keep[[column[s] for s in wanted]] = True
                target = (cash + value.sum()) / len(wanted)
                sell(np.where(keep, np.maximum(value - target, 0.0), value))
                value *= np.where(at_open > 0, close[row] / at_open, 1.0)
                moved_to_open = True
            else:
                value *= np.where(previous > 0, close[row] / previous, 1.0)
            value = np.nan_to_num(value)
        if wanted is not None:
            keep = np.zeros(len(stocks), dtype=bool)
            keep[[column[s] for s in wanted]] = True
            target = (cash + value.sum()) / len(wanted)
            if not moved_to_open:
                sell(np.where(keep, np.maximum(value - target, 0.0), value))
            buy(np.where(keep, np.maximum(target - value, 0.0), 0.0))
            held += [(day, stocks[j], value[j]) for j in np.flatnonzero(value > 0)]
        equity.append(cash + value.sum())

    return Result(
        equity=pd.Series(equity, index=days, name="equity"),
        holdings=pd.DataFrame(held, columns=["trade_day", "stock", "value"]),
        costs=costs,
        traded=traded,
    )


def targets_from(signal_at, days: pd.DatetimeIndex, cfg: MomentumConfig) -> dict[pd.Timestamp, list[str]]:
    """Run `signal_at(day)` on each quarter's last day and hold its top names from the trade day on. Quarters with too few names are skipped."""
    out = {}
    for signal_day, trade_day in schedule(days, cfg.trade_lag):
        names = pick(signal_at(signal_day), cfg.holdings)
        if len(names) == cfg.holdings:
            out[trade_day] = names
    return out


def stats(equity: pd.Series, start_value: float | None = None) -> dict:
    """Return, risk and drawdown of an equity curve. `start_value` is what it was worth before its first row."""
    base = float(equity.iloc[0]) if start_value is None else start_value
    returns = equity.pct_change()
    returns.iloc[0] = equity.iloc[0] / base - 1
    years = len(equity) / 252
    total = float(equity.iloc[-1] / base - 1)
    deviation = float(returns.std())
    return {
        "total_return": total,
        "annualized_return": float((1 + total) ** (1 / years) - 1),
        "annualized_volatility": deviation * 252 ** 0.5,
        "sharpe": float(returns.mean() / deviation * 252 ** 0.5) if deviation > 0 else None,
        "max_drawdown": float((equity / equity.cummax().clip(lower=base) - 1).min()),
    }


def period_return(equity: pd.Series, start: str, end: str) -> float:
    """Return from the last close before `start` to the last close on or before `end`."""
    before = equity[equity.index < pd.Timestamp(start)]
    inside = equity[(equity.index >= pd.Timestamp(start)) & (equity.index <= pd.Timestamp(end))]
    base = before.iloc[-1] if len(before) else inside.iloc[0]
    return float(inside.iloc[-1] / base - 1)
