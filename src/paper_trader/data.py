"""Daily close and volume from the Taiwan Stock Exchange (TWSE)."""
from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

import pandas as pd

from .config import KNOWN_SPLITS

URL = "https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date={ym}01&stockNo={stock}&response=json"
COLUMNS = ["date", "volume", "close"]


def _parse(payload: dict) -> list[tuple]:
    rows = []
    for r in payload.get("data", []):
        y, m, d = r[0].strip().split("/")           # ROC calendar, e.g. 115/12/04
        volume = float(r[1].replace(",", ""))
        close = pd.to_numeric(r[6].replace(",", ""), errors="coerce")
        rows.append((pd.Timestamp(int(y) + 1911, int(m), int(d)), volume, close))
    return rows


def fetch_month(stock: str, year: int, month: int, retries: int = 4) -> list[tuple]:
    url = URL.format(ym=f"{year}{month:02d}", stock=stock)
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (paper trading script)"})
            payload = json.loads(urllib.request.urlopen(req, timeout=30).read().decode("utf-8"))
            if payload.get("stat") == "OK":
                return _parse(payload)
            last = payload.get("stat")
            if last and "沒有符合" in last:          # no trading days in that month yet
                return []
        except Exception as exc:                     # network errors: retry
            last = repr(exc)
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"TWSE request failed for {stock} {year}-{month:02d}: {last}")


def fetch_recent(stock: str, months: int = 4, today: pd.Timestamp | None = None) -> pd.DataFrame:
    today = today or pd.Timestamp.now(tz="Asia/Taipei").tz_localize(None)
    rows = []
    for k in range(months - 1, -1, -1):
        p = today.to_period("M") - k
        rows += fetch_month(stock, p.year, p.month)
        time.sleep(3)
    return pd.DataFrame(rows, columns=COLUMNS)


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
