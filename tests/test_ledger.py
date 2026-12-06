import pandas as pd

from paper_trader.config import Config
from paper_trader.ledger import build_ledger, fee


def test_minimum_fee():
    cfg = Config()
    assert fee(1_000, cfg) == 20
    assert fee(100_000, cfg) == 142


def test_buy_sell_cash_flow():
    cfg = Config(start_date="2024-01-01", initial_cash=100_000)
    idx = pd.bdate_range("2024-01-01", periods=3)
    close = pd.Series([50.0, 55.0, 60.0], index=idx)
    hold = pd.Series([True, False, False], index=idx)
    ledger = build_ledger(close, hold, cfg)
    # day 1: 1997 shares cost 99,850 plus a fee of 142
    assert ledger.loc[0, "shares"] == 1997 and ledger.loc[0, "action"] == "BUY"
    assert ledger.loc[0, "cash"] == 100_000 - 99_850 - 142
    # day 2: sell at 55, fee 157, tax 110
    amount = 1997 * 55
    assert ledger.loc[1, "action"] == "SELL"
    assert ledger.loc[1, "cash"] == 8 + amount - round(amount * 0.001425) - round(amount * 0.001)
    assert ledger.loc[2, "equity"] == ledger.loc[1, "equity"]       # in cash, nothing changes
    assert ledger.loc[2, "buy_and_hold_equity"] == 8 + 1997 * 60
