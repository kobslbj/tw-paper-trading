"""Every number the strategy and the paper account depend on. Changing any of them restarts the record."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Config:
    stock_no: str = "0050"
    # Strategy: sell when today's volume is more than `multiple` times the mean
    # volume of the previous `lookback` trading days; stay out for `days_out`
    # trading days, then buy back.
    multiple: float = 2.0
    lookback: int = 20
    days_out: int = 5
    # Paper account.
    start_date: str = "2026-12-07"      # first trading day on or after this date
    initial_cash: int = 100_000         # NT$
    # Taiwan costs for an equity ETF.
    fee_rate: float = 0.001425          # broker fee, each side, no discount assumed
    min_fee: int = 20                   # NT$ per order
    sell_tax_rate: float = 0.001        # securities transaction tax, sell side only


CONFIG = Config()

# Share splits: volumes before the date are multiplied by the ratio so that
# they are comparable with later volumes. (date, ratio)
KNOWN_SPLITS = {"0050": [("2025-06-18", 4)]}
