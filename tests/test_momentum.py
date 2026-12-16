"""The momentum rule and its backtest must not read the future, and the money must add up."""
import numpy as np
import pandas as pd
import pytest

from paper_trader.momentum import (
    MomentumConfig, apply_capital_reductions, drop_before_listing, intraday_signal, pick, quarter_ends, schedule, simulate, targets_from, total_signal,
)

CFG = MomentumConfig(lookback=20, holdings=3)


def market(n_days=400, n_stocks=12, seed=0):
    rng = np.random.default_rng(seed)
    days = pd.bdate_range("2021-01-04", periods=n_days)
    stocks = [f"S{i:02d}" for i in range(n_stocks)]
    overnight = rng.normal(0.0003, 0.008, (n_days, n_stocks))
    intraday = rng.normal(0.0, 0.012, (n_days, n_stocks))
    close = pd.DataFrame(100 * np.exp(np.cumsum(overnight + intraday, axis=0)), index=days, columns=stocks)
    open_ = close / np.exp(intraday)
    return open_, close


def run(open_, close, sell_at_open=False, cfg=CFG):
    targets = targets_from(lambda day: intraday_signal(open_, close, day, cfg.lookback), close.index, cfg)
    return targets, simulate(targets, open_, close, cfg, sell_at_open=sell_at_open)


def test_signal_is_the_sum_of_intraday_log_returns():
    days = pd.bdate_range("2024-01-01", periods=3)
    open_ = pd.DataFrame({"A": [100.0, 100.0, 100.0], "B": [100.0, 100.0, 100.0]}, index=days)
    close = pd.DataFrame({"A": [110.0, 100.0, 121.0], "B": [100.0, 90.0, 100.0]}, index=days)
    signal = intraday_signal(open_, close, days[2], lookback=2)
    assert signal["A"] == pytest.approx(np.log(1.21)) and signal["B"] == pytest.approx(np.log(0.9))


def test_signal_ignores_the_overnight_gap_and_total_signal_does_not():
    days = pd.bdate_range("2024-01-01", periods=3)
    open_ = pd.DataFrame({"A": [100.0, 200.0, 400.0]}, index=days)        # doubles overnight, flat in the day
    close = open_.copy()
    assert intraday_signal(open_, close, days[2], 2)["A"] == pytest.approx(0)
    assert total_signal(close, days[2], 2)["A"] == pytest.approx(np.log(4))


def test_a_stock_with_too_little_history_or_no_price_today_is_left_out():
    open_, close = market(n_days=30, n_stocks=3)
    open_.iloc[:15, 0] = close.iloc[:15, 0] = np.nan          # S00 has 15 days
    open_.iloc[-1, 1] = close.iloc[-1, 1] = np.nan            # S01 did not trade on the signal day
    signal = intraday_signal(open_, close, close.index[-1], lookback=20)
    assert pd.isna(signal["S00"]) and pd.isna(signal["S01"]) and not pd.isna(signal["S02"])


def test_pick_takes_the_highest_and_breaks_ties_by_id():
    signal = pd.Series({"B": 1.0, "A": 1.0, "C": 2.0, "D": np.nan, "E": 0.5})
    assert pick(signal, 2) == ["C", "A"]
    assert pick(signal[::-1], 3) == ["C", "A", "B"]


def test_quarter_ends_need_a_later_day_and_trades_come_two_days_after():
    days = pd.bdate_range("2024-03-25", "2024-06-28")         # ends on the last trading day of June
    assert quarter_ends(days) == [pd.Timestamp("2024-03-29")]
    assert schedule(days, 2) == [(pd.Timestamp("2024-03-29"), pd.Timestamp("2024-04-02"))]
    assert schedule(days[:6], 2) == []                        # the trade day has not happened yet


def test_truncating_the_future_changes_nothing():
    open_, close = market()
    targets, full = run(open_, close)
    rng = np.random.default_rng(1)
    for cut in rng.integers(120, len(close), size=25):
        part_targets, part = run(open_.iloc[:cut], close.iloc[:cut])
        assert part_targets == {day: names for day, names in targets.items() if day <= close.index[cut - 1]}
        pd.testing.assert_series_equal(part.equity, full.equity.iloc[:len(part.equity)])


@pytest.mark.parametrize("sell_at_open", [False, True])
def test_replacing_the_future_with_noise_changes_nothing(sell_at_open):
    open_, close = market()
    _, full = run(open_, close, sell_at_open)
    noise_open, noise_close = market(seed=99)
    for cut in (130, 200, 333):
        mixed_open = pd.concat([open_.iloc[:cut], noise_open.iloc[cut:]])
        mixed_close = pd.concat([close.iloc[:cut], noise_close.iloc[cut:]])
        _, mixed = run(mixed_open, mixed_close, sell_at_open)
        seen = full.equity.index < close.index[cut]
        pd.testing.assert_series_equal(mixed.equity[seen], full.equity[seen])


def test_what_is_held_was_chosen_before_the_trade_day():
    open_, close = market()
    targets, _ = run(open_, close)
    for signal_day, trade_day in schedule(close.index, CFG.trade_lag):
        expected = pick(intraday_signal(open_.loc[:signal_day], close.loc[:signal_day], signal_day, CFG.lookback), CFG.holdings)
        assert targets[trade_day] == expected and signal_day < trade_day


def test_flat_prices_lose_exactly_the_costs():
    days = pd.bdate_range("2024-01-01", periods=5)
    flat = pd.DataFrame(100.0, index=days, columns=["A", "B", "C", "D"])
    cfg = MomentumConfig(holdings=2, initial_cash=1_000_000)
    result = simulate({days[0]: ["A", "B"], days[2]: ["A", "C"]}, flat, flat, cfg)
    # Day 0: buy two names. Day 2: sell B (fee and 0.3% tax), buy C. A is left almost alone.
    assert result.equity.iloc[-1] == pytest.approx(1_000_000 - result.costs)
    assert result.costs > 0 and (result.equity.diff().dropna() <= 0).all()
    last = result.holdings[result.holdings["trade_day"] == days[2]]
    assert set(last["stock"]) == {"A", "C"}
    assert last["value"].max() / last["value"].min() < 1.01          # equal weight again


def test_selling_at_the_open_misses_the_day_move_of_what_was_sold():
    days = pd.bdate_range("2024-01-01", periods=3)
    close = pd.DataFrame({"A": [100.0, 100.0, 150.0], "B": [100.0, 100.0, 100.0]}, index=days)
    open_ = pd.DataFrame(100.0, index=days, columns=["A", "B"])       # A gains 50% inside day 2
    cfg = MomentumConfig(holdings=1, fee_rate=0, min_fee=0, sell_tax_rate=0)
    targets = {days[0]: ["A"], days[2]: ["B"]}
    assert simulate(targets, open_, close, cfg).equity.iloc[-1] == pytest.approx(1_500_000)
    assert simulate(targets, open_, close, cfg, sell_at_open=True).equity.iloc[-1] == pytest.approx(1_000_000)


def test_cash_never_goes_negative():
    open_, close = market()
    targets, result = run(open_, close)
    held = result.holdings.groupby("trade_day")["value"].sum()
    assert (result.equity[held.index] - held >= -1e-6).all()


def test_a_capital_reduction_stops_looking_like_a_gain():
    days = pd.bdate_range("2022-09-12", periods=4)
    adj = pd.DataFrame({"2603": [80.0, 80.8, 169.0, 170.0], "1101": [40.0, 40.0, 40.0, 40.0]}, index=days)
    events = pd.DataFrame([{"stock_id": "2603", "resume_date": days[2].date().isoformat(), "last_close_before": 80.8, "reference_price": 187.0}])
    fixed = apply_capital_reductions(adj, events)
    assert fixed["2603"].pct_change().iloc[2] == pytest.approx(169 / 187 - 1)       # -9.6%, not +109%
    assert fixed["2603"].pct_change().iloc[1] == pytest.approx(0.01)                # earlier returns untouched
    assert fixed["2603"].iloc[3] == 170.0 and fixed["1101"].equals(adj["1101"])


def test_days_before_and_just_after_listing_are_blanked():
    days = pd.bdate_range("2024-01-01", periods=12)
    table = pd.DataFrame(1.0, index=days, columns=["NEW", "OLD", "UNKNOWN"])
    listing = pd.Series({"NEW": days[3], "OLD": pd.Timestamp("2010-01-01"), "UNKNOWN": pd.NaT})
    out = drop_before_listing(table, listing, skip_days=5)
    assert out["NEW"].isna().sum() == 8 and out["NEW"].first_valid_index() == days[8]     # 3 before + 5 after
    assert out["OLD"].notna().all() and out["UNKNOWN"].notna().all()
