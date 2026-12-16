"""Write made-up CSV files in the exact format the real daily run writes.

The dashboard needs data to draw before the real paper account has any. This
script invents prices and volumes, then runs the real strategy and ledger code
from src/paper_trader on them, so the files have the same columns and number
formats as data/*.csv.

Run from the repo root:  uv run python web/fixtures/make_fixtures.py
"""
from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

from paper_trader.config import CONFIG
from paper_trader.ledger import build_ledger
from paper_trader.strategy import hits, hold_at_close, plan_for_next_close, volume_ratio

HERE = Path(__file__).resolve().parent
CFG = replace(CONFIG, start_date="2026-04-13")
SPIKE_DAYS = [45, 46, 83, 118]      # row numbers with about three times the usual volume
# One made-up cash dividend, on a day the demo account is holding shares.
DIVIDENDS = pd.DataFrame({"ex_date": [pd.Timestamp("2026-07-21")], "cash_per_share": [0.6]})


def made_up_prices(n_days: int) -> pd.DataFrame:
    rng = np.random.default_rng(50)
    days = pd.bdate_range("2026-03-02", periods=n_days)
    close = np.round(100 * np.exp(np.cumsum(rng.normal(0.0004, 0.011, n_days))), 2)
    volume = np.round(60e6 * rng.lognormal(0, 0.25, n_days))
    for i in SPIKE_DAYS:
        if i < n_days:
            volume[i] *= 3.2
            close[i:] = np.round(close[i:] * 0.97, 2)
    for ex_date, amount in DIVIDENDS.itertuples(index=False):
        close[days >= ex_date] = np.round(close[days >= ex_date] - amount, 2)   # the price drops by the dividend
    return pd.DataFrame({"date": days, "volume": volume, "close": close})


def write(folder: str, n_days: int) -> None:
    out = HERE / folder
    out.mkdir(exist_ok=True)
    prices = made_up_prices(n_days)
    prices.to_csv(out / "prices_0050.csv", index=False)

    px = prices.set_index("date")
    volume, close = px["volume"], px["close"]
    ratio = volume_ratio(volume, CFG.lookback)
    hit = hits(volume, CFG.multiple, CFG.lookback)

    # One decision per day from the start date, each made with only the rows up to that day.
    decisions = []
    for day in close.index[close.index >= pd.Timestamp(CFG.start_date) - pd.Timedelta(days=3)]:
        seen = hit[:day]
        decisions.append({
            "recorded_at": f"{day.date().isoformat()}T17:31:07+08:00",
            "as_of": day.date().isoformat(),
            "close": float(close[day]),
            "volume": int(volume[day]),
            "volume_ratio": round(float(ratio[day]), 3),
            "hit": bool(hit[day]),
            "hold_after_next_close": plan_for_next_close(seen, CFG.days_out),
        })
    pd.DataFrame(decisions).to_csv(out / "decisions.csv", index=False)

    build_ledger(close, hold_at_close(hit, CFG.days_out), CFG, DIVIDENDS).to_csv(out / "ledger.csv", index=False)
    print(f"{folder}: {len(prices)} price rows, {len(decisions)} decisions")


if __name__ == "__main__":
    write("demo", 140)        # several months with four volume spikes
    write("first-days", 32)   # the paper account is two days old
