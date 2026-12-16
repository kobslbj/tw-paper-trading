"""Run once after each market close: update prices, record tomorrow's decision, rebuild the ledger."""
from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

from .config import CONFIG
from .data import (
    comparable_volume, dividends_without_amount, fetch_dividend_notices, fetch_latest,
    merge_dividends_into_file, merge_into_file, read_dividends, weekday_gaps,
)
from .ledger import build_ledger
from .strategy import hits, hold_at_close, plan_for_next_close, volume_ratio

DATA = Path(__file__).resolve().parents[2] / "data"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true", help="use data/prices.csv without calling TWSE")
    args = parser.parse_args()
    cfg = CONFIG
    price_file = DATA / f"prices_{cfg.stock_no}.csv"
    if args.offline:
        prices = pd.read_csv(price_file, parse_dates=["date"])
    else:
        prices = merge_into_file(fetch_latest(cfg.stock_no), price_file)

    gaps = weekday_gaps(prices["date"], cfg.start_date)
    if gaps:
        print("weekdays without a row since the start (holiday or missed run, check by hand):", ", ".join(gaps))

    volume = comparable_volume(prices, cfg.stock_no)
    close = prices.set_index("date")["close"]
    ratio = volume_ratio(volume, cfg.lookback)
    hit = hits(volume, cfg.multiple, cfg.lookback)
    hold = hold_at_close(hit, cfg.days_out)

    # 1. Write down the decision for the next close before that day exists.
    as_of = close.index[-1]
    decision = {
        "recorded_at": pd.Timestamp.now(tz="Asia/Taipei").isoformat(timespec="seconds"),
        "as_of": as_of.date().isoformat(),
        "close": float(close.iloc[-1]),
        "volume": int(volume.iloc[-1]),
        "volume_ratio": round(float(ratio.iloc[-1]), 3),
        "hit": bool(hit.iloc[-1]),
        "hold_after_next_close": plan_for_next_close(hit, cfg.days_out),
    }
    decision_file = DATA / "decisions.csv"
    log = pd.read_csv(decision_file) if decision_file.exists() else pd.DataFrame(columns=list(decision))
    if decision["as_of"] not in set(log["as_of"].astype(str)):
        log = pd.concat([log, pd.DataFrame([decision])], ignore_index=True)
        log.to_csv(decision_file, index=False)

    # 2. Cash dividends. This comes after the decision so that a failure here cannot hold the decision back.
    dividend_file = DATA / f"dividends_{cfg.stock_no}.csv"
    dividends = read_dividends(dividend_file)
    if not args.offline:
        try:
            dividends = merge_dividends_into_file(fetch_dividend_notices(cfg.stock_no), dividend_file)
        except Exception as exc:             # the notice stays in the table for weeks; the next run picks it up
            print(f"WARNING: could not update dividends ({exc!r}); using the stored file")
    unknown = dividends_without_amount(dividends, as_of)
    if unknown:
        print("WARNING: ex-dividend dates with no amount, not booked in the ledger:", ", ".join(unknown))

    # 3. Rebuild the paper account from the first day.
    ledger = build_ledger(close, hold, cfg, dividends)
    ledger.to_csv(DATA / "ledger.csv", index=False)

    print(f"data through {decision['as_of']}: close {decision['close']}, volume ratio {decision['volume_ratio']}, hit {decision['hit']}")
    print("plan for the next close:", "hold 0050" if decision["hold_after_next_close"] else "be in cash")
    if len(ledger):
        last = ledger.iloc[-1]
        print(f"paper account on {last['date']}: equity {last['equity']:,.0f}, buy-and-hold {last['buy_and_hold_equity']:,.0f}")
    else:
        print(f"paper account starts on the first trading day on or after {cfg.start_date}")


if __name__ == "__main__":
    main()
