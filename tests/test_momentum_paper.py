"""Paper trading of the momentum rule: one decision per quarter, on time, and a ledger built only from recorded decisions."""
import numpy as np
import pandas as pd

from paper_trader.momentum import MomentumConfig
from paper_trader.momentum_paper import build_ledger, expected_trade_day, new_targets

CFG = MomentumConfig(lookback=30, holdings=3)


def market(end, n_stocks=8):
    rng = np.random.default_rng(0)
    days = pd.bdate_range("2026-09-01", end)
    close = pd.DataFrame(100 * np.exp(np.cumsum(rng.normal(0, 0.01, (len(days), n_stocks)), axis=0)), index=days, columns=[f"S{j}" for j in range(n_stocks)])
    return close.shift(1).fillna(100.0), close


def at(text):
    return pd.Timestamp(text, tz="Asia/Taipei")


def test_nothing_is_written_until_the_quarter_is_known_to_be_over():
    open_, close = market("2026-12-31")
    assert new_targets(open_, close, set(), CFG, at("2026-12-31 18:00")).empty


def test_one_decision_per_quarter_with_its_trade_day():
    open_, close = market("2027-01-01")
    added = new_targets(open_, close, set(), CFG, at("2027-01-01 18:00"))
    assert len(added) == 3 and set(added["signal_day"]) == {"2026-12-31"}
    assert set(added["trade_day"]) == {"2027-01-04"} and not added["late"].any()
    assert new_targets(open_, close, {pd.Timestamp("2026-12-31")}, CFG, at("2027-01-01 18:00")).empty


def test_a_decision_written_after_the_trade_close_is_marked_late():
    open_, close = market("2027-01-08")
    assert not new_targets(open_, close, set(), CFG, at("2027-01-04 13:29")).late.any()
    assert new_targets(open_, close, set(), CFG, at("2027-01-04 13:30")).late.all()


def test_quarters_before_the_start_are_ignored():
    open_, close = market("2027-01-08")
    assert set(new_targets(open_, close, set(), CFG, at("2027-01-01 18:00"))["signal_day"]) == {"2026-12-31"}   # not 2026-09-30


def test_the_expected_trade_day_counts_missing_days_as_weekdays():
    days = pd.bdate_range("2026-12-28", "2026-12-31")
    assert expected_trade_day(days, pd.Timestamp("2026-12-31"), 2) == pd.Timestamp("2027-01-04")
    assert expected_trade_day(days.append(pd.DatetimeIndex(["2027-01-04"])), pd.Timestamp("2026-12-31"), 2) == pd.Timestamp("2027-01-05")


def test_the_ledger_starts_at_the_first_trade_and_is_empty_before_it():
    open_, close = market("2027-01-08")
    targets = new_targets(open_, close, set(), CFG, at("2027-01-01 18:00"))
    ledger = build_ledger(targets, open_, close, CFG)
    assert str(ledger["date"].iloc[0]) == "2027-01-04" and len(ledger) == 5
    assert ledger["equity"].iloc[0] < CFG.initial_cash                   # fees on the first purchase
    assert build_ledger(targets, open_.loc[:"2027-01-01"], close.loc[:"2027-01-01"], CFG).empty
