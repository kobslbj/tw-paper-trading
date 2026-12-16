"""Paper account: all trades at the day's closing price, whole shares, Taiwan costs, cash dividends."""
from __future__ import annotations

import pandas as pd

from .config import Config


def fee(amount: float, cfg: Config) -> int:
    return max(round(amount * cfg.fee_rate), cfg.min_fee)


def build_ledger(close: pd.Series, hold: pd.Series, cfg: Config, dividends: pd.DataFrame | None = None) -> pd.DataFrame:
    """One row per trading day from cfg.start_date. `hold` says what to hold after each close.

    `dividends` has the columns ex_date and cash_per_share. Shares held coming
    into an ex-dividend date receive the cash on that date, before the day's
    trade. (The fund really pays some weeks later; booking it on the ex-date is
    what a total-return index does, and it cancels the price drop of that day.)
    """
    days = close.index[close.index >= pd.Timestamp(cfg.start_date)]
    known = dividends.dropna() if dividends is not None else None
    cash, shares = float(cfg.initial_cash), 0
    bh_cash, bh_shares = float(cfg.initial_cash), 0          # benchmark: buy on day one and hold
    rows = []
    for i, day in enumerate(days):
        price, action, cost = float(close[day]), "", 0
        # Every ex-date since the previous row, so a day the script missed does not lose a dividend.
        per_share = 0.0
        if known is not None and i > 0:
            per_share = float(known.loc[(known["ex_date"] > days[i - 1]) & (known["ex_date"] <= day), "cash_per_share"].sum())
        dividend = round(shares * per_share, 2)
        cash += dividend
        bh_cash += bh_shares * per_share
        if i == 0:
            n = _affordable(bh_cash, price, cfg)
            bh_cash -= n * price + fee(n * price, cfg)
            bh_shares = n
        if hold[day] and shares == 0:
            n = _affordable(cash, price, cfg)
            if n > 0:
                cost = fee(n * price, cfg)
                cash -= n * price + cost
                shares, action = n, "BUY"
        elif not hold[day] and shares > 0:
            amount = shares * price
            cost = fee(amount, cfg) + round(amount * cfg.sell_tax_rate)
            cash += amount - cost
            shares, action = 0, "SELL"
        rows.append({
            "date": day.date().isoformat(), "close": price, "action": action, "cost": cost, "dividend": dividend,
            "shares": shares, "cash": round(cash, 2), "equity": round(cash + shares * price, 2),
            "buy_and_hold_equity": round(bh_cash + bh_shares * price, 2),
        })
    return pd.DataFrame(rows)


def _affordable(cash: float, price: float, cfg: Config) -> int:
    n = int(cash // price)
    while n > 0 and n * price + fee(n * price, cfg) > cash:
        n -= 1
    return n
