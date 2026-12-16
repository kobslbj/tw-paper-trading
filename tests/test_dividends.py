import pandas as pd
import pytest

from paper_trader.config import Config
from paper_trader.data import merge_dividends_into_file, parse_dividend_notices
from paper_trader.ledger import build_ledger

CFG = Config(start_date="2024-01-01", initial_cash=100_000)
DAYS = pd.bdate_range("2024-01-01", periods=4)           # Mon 1st to Thu 4th


def dividend(day, amount):
    return pd.DataFrame({"ex_date": [pd.Timestamp(day)], "cash_per_share": [amount]})


def test_shares_held_into_the_ex_date_receive_cash_that_day():
    close = pd.Series([50.0, 50.0, 49.0, 49.0], index=DAYS)
    hold = pd.Series(True, index=DAYS)
    ledger = build_ledger(close, hold, CFG, dividend("2024-01-03", 1.0))
    assert list(ledger["dividend"]) == [0, 0, 1997.0, 0]
    assert ledger.loc[2, "cash"] == 8 + 1997
    # The price fell by the dividend, so equity is unchanged: that is what "total return" means.
    assert ledger.loc[2, "equity"] == ledger.loc[1, "equity"]
    assert ledger.loc[2, "buy_and_hold_equity"] == ledger.loc[2, "equity"]


def test_no_dividend_while_in_cash_but_buy_and_hold_still_gets_it():
    close = pd.Series([50.0, 50.0, 49.0, 49.0], index=DAYS)
    hold = pd.Series([True, False, False, False], index=DAYS)       # sold on the 2nd
    with_dividend = build_ledger(close, hold, CFG, dividend("2024-01-03", 1.0))
    without = build_ledger(close, hold, CFG)
    assert with_dividend["dividend"].sum() == 0
    assert list(with_dividend["equity"]) == list(without["equity"])
    assert with_dividend.loc[3, "buy_and_hold_equity"] == without.loc[3, "buy_and_hold_equity"] + 1997


def test_selling_on_the_ex_date_still_receives_it_and_buying_on_it_does_not():
    close = pd.Series([50.0, 50.0, 49.0, 49.0], index=DAYS)
    sold_that_day = build_ledger(close, pd.Series([True, True, False, False], index=DAYS), CFG, dividend("2024-01-03", 1.0))
    assert sold_that_day.loc[2, "action"] == "SELL" and sold_that_day.loc[2, "dividend"] == 1997.0
    on_the_first_day = build_ledger(close, pd.Series(True, index=DAYS), CFG, dividend("2024-01-01", 1.0))
    assert on_the_first_day["dividend"].sum() == 0
    assert on_the_first_day.loc[0, "buy_and_hold_equity"] == on_the_first_day.loc[0, "equity"]


def test_an_ex_date_on_a_day_with_no_row_is_booked_on_the_next_row():
    close = pd.Series([50.0, 50.0, 49.0], index=DAYS[[0, 1, 3]])     # the 3rd is missing
    ledger = build_ledger(close, pd.Series(True, index=close.index), CFG, dividend("2024-01-03", 1.0))
    assert list(ledger["dividend"]) == [0, 0, 1997.0]


def test_a_dividend_with_no_amount_yet_is_left_out():
    close = pd.Series([50.0, 50.0, 49.0, 49.0], index=DAYS)
    ledger = build_ledger(close, pd.Series(True, index=DAYS), CFG, dividend("2024-01-03", float("nan")))
    assert ledger["dividend"].sum() == 0


NOTICE = {"Date": "1160120", "Code": "0050", "Exdividend": "息", "CashDividend": "1.250000"}


def test_reads_the_exchange_notice_table():
    rows = [NOTICE, {**NOTICE, "Code": "2330"}, {**NOTICE, "Date": "1160721", "CashDividend": ""}]
    out = parse_dividend_notices(rows, "0050")
    assert list(out["ex_date"]) == [pd.Timestamp("2027-01-20"), pd.Timestamp("2027-07-21")]
    assert out.loc[0, "cash_per_share"] == 1.25 and pd.isna(out.loc[1, "cash_per_share"])


def test_refuses_a_stock_dividend():
    with pytest.raises(RuntimeError):
        parse_dividend_notices([{**NOTICE, "Exdividend": "權"}], "0050")


def test_the_file_keeps_an_amount_once_known(tmp_path):
    path = tmp_path / "dividends.csv"
    day = "2027-01-20"
    merge_dividends_into_file(dividend(day, float("nan")), path)
    assert pd.isna(merge_dividends_into_file(dividend(day, float("nan")), path).loc[0, "cash_per_share"])
    assert merge_dividends_into_file(dividend(day, 1.25), path).loc[0, "cash_per_share"] == 1.25
    # The notice drops out of the exchange's table after the date; an empty fetch must not erase it.
    later = merge_dividends_into_file(dividend(day, float("nan")), path)
    assert len(later) == 1 and later.loc[0, "cash_per_share"] == 1.25
