"""Check that the daily run has kept up. Exits with status 1 and prints what is wrong.

Run by .github/workflows/watchdog.yml a few hours after the daily run is due.
The check needs no holiday calendar: it asks the exchange which trading day is
the latest, and compares that with the latest day a decision was recorded for.
"""
from __future__ import annotations

import sys

import pandas as pd

from .config import CONFIG
from .data import dividends_without_amount, fetch_latest, read_dividends
from .run_daily import DATA


def find_problems(decisions: pd.DataFrame, dividends: pd.DataFrame, exchange_latest: pd.Timestamp) -> list[str]:
    """Empty when the record is up to date. `exchange_latest` is the latest trading day the exchange has published."""
    problems = []
    recorded = pd.to_datetime(decisions["as_of"]).max() if len(decisions) else None
    if recorded is None or recorded < exchange_latest:
        have = "nothing" if recorded is None else recorded.date().isoformat()
        problems.append(
            f"The exchange has published {exchange_latest.date().isoformat()}, but the latest decision is for {have}. "
            "The daily run is late or failed."
        )
    for day in dividends_without_amount(dividends, exchange_latest):
        problems.append(f"The ex-dividend date {day} has passed and its amount is still unknown, so the ledger has not booked it.")
    return problems


def main() -> int:
    cfg = CONFIG
    decision_file = DATA / "decisions.csv"
    decisions = pd.read_csv(decision_file) if decision_file.exists() else pd.DataFrame(columns=["as_of"])
    dividends = read_dividends(DATA / f"dividends_{cfg.stock_no}.csv")
    exchange_latest = fetch_latest(cfg.stock_no)["date"].iloc[0]
    problems = find_problems(decisions, dividends, exchange_latest)
    for problem in problems:
        print(problem)
    if not problems:
        print(f"up to date: the latest decision is for {exchange_latest.date().isoformat()}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
