"""Daily close and volume from the Taiwan Stock Exchange (TWSE)."""
from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

import pandas as pd

from .config import KNOWN_SPLITS

URL = "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL"
COLUMNS = ["date", "volume", "close"]


def fetch_latest(stock: str, retries: int = 4) -> pd.DataFrame:
    """The latest trading day's row for one stock, from the exchange's open-data API.

    The endpoint only serves the most recent trading day, so the stored price
    file is the history: a day on which this script does not run is a day missing.
    """
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": "paper-trading-script"})
            rows = json.loads(urllib.request.urlopen(req, timeout=60).read().decode("utf-8"))
            for r in rows:
                if r["Code"] == stock:
                    roc = r["Date"]                  # ROC calendar, e.g. 1151204
                    day = pd.Timestamp(int(roc[:-4]) + 1911, int(roc[-4:-2]), int(roc[-2:]))
                    close = pd.to_numeric(r["ClosingPrice"], errors="coerce")
                    return pd.DataFrame([(day, float(r["TradeVolume"]), close)], columns=COLUMNS)
            last = f"{stock} not in the response"
        except Exception as exc:                     # network errors: retry
            last = repr(exc)
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"TWSE open-data request failed: {last}")


def weekday_gaps(dates: pd.Series, since: str) -> list[str]:
    """Weekdays with no row after `since`. Holidays show up here too; a missed run looks the same."""
    have = set(pd.to_datetime(dates))
    days = pd.bdate_range(pd.Timestamp(since), max(have))
    return [d.date().isoformat() for d in days if d not in have]


def merge_into_file(new: pd.DataFrame, path: Path) -> pd.DataFrame:
    """Add newly fetched rows to the stored price file and return the whole history."""
    if path.exists():
        old = pd.read_csv(path, parse_dates=["date"])
        new = pd.concat([old, new])
    out = new.drop_duplicates("date", keep="last").sort_values("date").reset_index(drop=True)
    out = out[(out["volume"] > 0) & out["close"].notna()]
    path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(path, index=False)
    return out


def comparable_volume(prices: pd.DataFrame, stock: str) -> pd.Series:
    """Volume in today's share units, plus a guard against a split we do not know about."""
    px = prices.set_index("date")
    vol = px["volume"].copy()
    known = [pd.Timestamp(d) for d, _ in KNOWN_SPLITS.get(stock, [])]
    for d, ratio in KNOWN_SPLITS.get(stock, []):
        vol[vol.index < pd.Timestamp(d)] *= ratio
    change = px["close"] / px["close"].shift(1)
    suspicious = [d for d in change[change < 0.6].index if d not in known]
    if suspicious:
        raise RuntimeError(f"Close fell more than 40% on {suspicious}; unrecorded split? Add it to KNOWN_SPLITS.")
    return vol
