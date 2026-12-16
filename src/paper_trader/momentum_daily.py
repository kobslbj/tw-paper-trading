"""The daily job for the intraday-momentum rule: store today's prices, and write down what to hold.

Run from the repo root:  uv run python -m paper_trader.momentum_daily

Each run stores the latest open and close of every stock in the universe, from
the two exchanges' open-data APIs. Those APIs serve the latest trading day only,
so the stored file is the history. Once a quarter has ended and enough history
exists, the run appends the names to hold to targets.csv. That file is only
ever appended to. A decision counts when it was recorded before the close of
the second trading day after the quarter's last day.

The rule needs `CONFIG.lookback` trading days of history for a stock, so no
decision can be written before the stored file is that long.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

from .data import _get_json, _roc_date
from .momentum import CONFIG, MomentumConfig, intraday_signal, pick, quarter_ends

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / "data" / "intraday-momentum"
TWSE_URL = "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL"
TPEX_URL = "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes"
PRICE_COLUMNS = ["date", "stock", "open", "close", "change"]
TARGET_COLUMNS = ["signal_day", "stock", "signal", "recorded_at"]


def parse_quotes(rows: list[dict], market: str, stocks: set[str]) -> pd.DataFrame:
    """Rows of either exchange's daily table as date, stock, open, close, change.

    `change` is the close minus the day's reference price, as the exchange
    states it. On an ex-dividend day the reference price is already lowered, so
    close / (close - change) is that day's return with the dividend included.
    A stock that did not trade has no numeric price and is left out.
    """
    names = (
        {"stock": "Code", "open": "OpeningPrice", "close": "ClosingPrice", "change": "Change"}
        if market == "TWSE"
        else {"stock": "SecuritiesCompanyCode", "open": "Open", "close": "Close", "change": "Change"}
    )
    out = []
    for row in rows:
        if row[names["stock"]] not in stocks:
            continue
        open_, close, change = (pd.to_numeric(str(row[names[k]]).replace(",", ""), errors="coerce") for k in ("open", "close", "change"))
        if pd.notna(open_) and pd.notna(close) and open_ > 0 and close > 0:
            out.append((_roc_date(row["Date"]), row[names["stock"]], float(open_), float(close), change))
    return pd.DataFrame(out, columns=PRICE_COLUMNS)


def merge_prices(new: pd.DataFrame, path: Path) -> pd.DataFrame:
    """Add newly fetched rows to the stored file and return the whole history."""
    if path.exists():
        new = pd.concat([pd.read_csv(path, dtype={"stock": str}, parse_dates=["date"]), new])
    out = new.drop_duplicates(["date", "stock"], keep="last").sort_values(["date", "stock"]).reset_index(drop=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(path, index=False)
    return out


def new_targets(prices: pd.DataFrame, targets: pd.DataFrame, cfg: MomentumConfig, now: pd.Timestamp) -> pd.DataFrame:
    """Decisions that can be written now and have not been written yet.

    One set of rows per finished quarter whose last day is not in `targets`,
    as long as `cfg.holdings` stocks have enough history on that day.
    """
    open_ = prices.pivot(index="date", columns="stock", values="open").sort_index()
    close = prices.pivot(index="date", columns="stock", values="close").sort_index()
    done = set(pd.to_datetime(targets["signal_day"]))
    out = []
    for day in quarter_ends(close.index):
        if day in done:
            continue
        signal = intraday_signal(open_, close, day, cfg.lookback)
        names = pick(signal, cfg.holdings)
        if len(names) < cfg.holdings:
            continue
        out += [(day.date().isoformat(), s, round(float(signal[s]), 6), now.isoformat(timespec="seconds")) for s in names]
    return pd.DataFrame(out, columns=TARGET_COLUMNS)


def main() -> None:
    universe = pd.read_csv(FOLDER / "universe.csv", dtype={"stock_id": str})
    stocks = set(universe["stock_id"])
    fetched = []
    for market, url in (("TWSE", TWSE_URL), ("TPEx", TPEX_URL)):
        wanted = set(universe.loc[universe["market"] == market, "stock_id"])
        try:
            quotes = parse_quotes(_get_json(url), market, wanted)
        except Exception as exc:                 # one exchange being down must not lose the other's day
            print(f"WARNING: {market} prices not fetched: {exc!r}", file=sys.stderr)
            continue
        print(f"{market}: {len(quotes)} of {len(wanted)} stocks, {sorted(set(quotes['date'].dt.date.astype(str)))}")
        fetched.append(quotes)
    prices = merge_prices(pd.concat(fetched) if fetched else pd.DataFrame(columns=PRICE_COLUMNS), FOLDER / "prices.csv")

    targets_path = FOLDER / "targets.csv"
    targets = pd.read_csv(targets_path, dtype={"stock": str}) if targets_path.exists() else pd.DataFrame(columns=TARGET_COLUMNS)
    added = new_targets(prices, targets, CONFIG, pd.Timestamp.now(tz="Asia/Taipei"))
    if len(added):
        pd.concat([targets, added]).to_csv(targets_path, index=False)
        print(f"wrote {len(added)} names to hold for the quarter ending {sorted(set(added['signal_day']))}")
    days = prices["date"].nunique()
    print(f"{days} trading days stored for {len(stocks)} stocks; the rule needs {CONFIG.lookback} before its first decision")
    if not fetched:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
