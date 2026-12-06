"""Paper account: all trades at the day's closing price, whole shares, Taiwan costs."""
from __future__ import annotations

import pandas as pd

from .config import Config


def fee(amount: float, cfg: Config) -> int:
    return max(round(amount * cfg.fee_rate), cfg.min_fee)


def build_ledger(close: pd.Series, hold: pd.Series, cfg: Config) -> pd.DataFrame:
    """One row per trading day from cfg.start_date. `hold` says what to hold after each close."""
    days = close.index[close.index >= pd.Timestamp(cfg.start_date)]
    cash, shares = float(cfg.initial_cash), 0
    bh_cash, bh_shares = float(cfg.initial_cash), 0          # benchmark: buy on day one and hold
    rows = []
    for i, day in enumerate(days):
        price, action, cost = float(close[day]), "", 0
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
            "date": day.date().isoformat(), "close": price, "action": action, "cost": cost,
            "shares": shares, "cash": round(cash, 2), "equity": round(cash + shares * price, 2),
            "buy_and_hold_equity": round(bh_cash + bh_shares * price, 2),
        })
    return pd.DataFrame(rows)


def _affordable(cash: float, price: float, cfg: Config) -> int:
    n = int(cash // price)
    while n > 0 and n * price + fee(n * price, cfg) > cash:
        n -= 1
    return n
