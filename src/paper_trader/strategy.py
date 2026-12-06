"""The volume rule. Every function here may only use data up to the row it writes."""
from __future__ import annotations

import pandas as pd


def volume_ratio(volume: pd.Series, lookback: int) -> pd.Series:
    """Today's volume divided by the mean volume of the previous `lookback` trading days."""
    return volume / volume.shift(1).rolling(lookback).mean()


def hits(volume: pd.Series, multiple: float, lookback: int) -> pd.Series:
    return volume_ratio(volume, lookback) > multiple


def hold_at_close(hit: pd.Series, days_out: int) -> pd.Series:
    """Whether to hold the ETF after the close of each day.

    A day's volume is only known after that day's close, so a hit on day t is
    acted on at the close of day t+1. The account then stays out through the
    close of day t+days_out and buys back at the close of day t+days_out+1.
    A new hit while out restarts the count.
    """
    recent_hit = pd.Series(False, index=hit.index)
    for k in range(1, days_out + 1):
        recent_hit |= hit.shift(k, fill_value=False)
    return ~recent_hit


def plan_for_next_close(hit: pd.Series, days_out: int) -> bool:
    """Decision for the next trading day's close, made with data through the last row of `hit`."""
    return not bool(hit.iloc[-days_out:].any())
