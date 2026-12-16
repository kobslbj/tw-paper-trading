"""The daily job of the intraday-momentum rule: reading the exchanges' tables and writing decisions once."""
import numpy as np
import pandas as pd

from paper_trader.momentum import MomentumConfig
from paper_trader.momentum_daily import TARGET_COLUMNS, merge_prices, new_targets, parse_quotes

TWSE = {"Date": "1151215", "Code": "2330", "OpeningPrice": "1,050.00", "ClosingPrice": "1,060.00", "Change": "-5.0000"}
TPEX = {"Date": "1151216", "SecuritiesCompanyCode": "3105", "Open": "200.00", "Close": "198.50", "Change": "+1.50"}


def test_both_exchanges_parse_to_the_same_columns():
    twse = parse_quotes([TWSE, {**TWSE, "Code": "9999"}], "TWSE", {"2330"})
    tpex = parse_quotes([TPEX], "TPEx", {"3105"})
    assert twse.to_dict("records") == [{"date": pd.Timestamp("2026-12-15"), "stock": "2330", "open": 1050.0, "close": 1060.0, "change": -5.0}]
    assert tpex.to_dict("records") == [{"date": pd.Timestamp("2026-12-16"), "stock": "3105", "open": 200.0, "close": 198.5, "change": 1.5}]


def test_a_stock_that_did_not_trade_is_left_out():
    assert parse_quotes([{**TWSE, "OpeningPrice": "", "ClosingPrice": ""}], "TWSE", {"2330"}).empty
    assert parse_quotes([{**TPEX, "Open": "----", "Close": "----"}], "TPEx", {"3105"}).empty


def test_fetching_the_same_day_twice_stores_it_once(tmp_path):
    day = parse_quotes([TWSE], "TWSE", {"2330"})
    merge_prices(day, tmp_path / "prices.csv")
    stored = merge_prices(day, tmp_path / "prices.csv")
    assert len(stored) == 1 and stored["stock"].iloc[0] == "2330"


def history(n_days, n_stocks=6, start="2027-01-04"):
    rng = np.random.default_rng(0)
    days = pd.bdate_range(start, periods=n_days)
    rows = [(d, f"S{j}", 100.0, 100.0 * np.exp(rng.normal(0, 0.01)), 0.0) for d in days for j in range(n_stocks)]
    return pd.DataFrame(rows, columns=["date", "stock", "open", "close", "change"])


def test_a_decision_is_written_once_per_finished_quarter_and_never_early():
    cfg = MomentumConfig(lookback=30, holdings=3)
    none = pd.DataFrame(columns=TARGET_COLUMNS)
    now = pd.Timestamp("2027-04-01T17:30:00+08:00")
    prices = history(70)                                         # through 2027-04-09
    assert new_targets(prices[prices["date"] <= "2027-03-31"], none, cfg, now).empty      # the quarter is not known to be over
    first = new_targets(prices, none, cfg, now)
    assert set(first["signal_day"]) == {"2027-03-31"} and len(first) == 3
    assert new_targets(prices, first, cfg, now).empty                                     # already written
    assert new_targets(history(20), none, cfg, now).empty                                 # too little history
