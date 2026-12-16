import pandas as pd

from paper_trader.watchdog import find_problems

NO_DIVIDENDS = pd.DataFrame({"ex_date": pd.to_datetime([]), "cash_per_share": []})


def decisions(*days):
    return pd.DataFrame({"as_of": list(days)})


def test_quiet_when_the_latest_trading_day_has_a_decision():
    assert find_problems(decisions("2026-12-14", "2026-12-15"), NO_DIVIDENDS, pd.Timestamp("2026-12-15")) == []


def test_quiet_on_a_holiday():
    # Nothing new from the exchange since Friday, so Friday's decision is still the latest one due.
    assert find_problems(decisions("2026-12-11"), NO_DIVIDENDS, pd.Timestamp("2026-12-11")) == []


def test_reports_a_run_that_fell_behind():
    problems = find_problems(decisions("2026-12-11"), NO_DIVIDENDS, pd.Timestamp("2026-12-14"))
    assert len(problems) == 1 and "2026-12-14" in problems[0] and "2026-12-11" in problems[0]


def test_reports_an_empty_record():
    assert len(find_problems(decisions(), NO_DIVIDENDS, pd.Timestamp("2026-12-14"))) == 1


def test_reports_a_past_dividend_with_no_amount_but_not_a_future_one():
    dividends = pd.DataFrame({
        "ex_date": pd.to_datetime(["2026-12-10", "2027-01-20"]),
        "cash_per_share": [float("nan"), float("nan")],
    })
    problems = find_problems(decisions("2026-12-15"), dividends, pd.Timestamp("2026-12-15"))
    assert len(problems) == 1 and "2026-12-10" in problems[0]
