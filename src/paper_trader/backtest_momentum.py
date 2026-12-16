"""Backtest the intraday-momentum rule against its comparisons and write the result.

The prices are not in this repository. Put these files in local/ (git ignores it):
    formo_prices.csv    stock_id,date,open,close,close_adj
    bench_0050.csv      date,close,close_adj
    formo_universe.csv  stock_id,name,market
    formo_capital_reductions.csv  stock_id,resume_date,last_close_before,reference_price
    formo_listing.csv   stock_id,listing_date,source

Run from the repo root:  uv run python -m paper_trader.backtest_momentum
Only the result goes to data/backtests/intraday-momentum/.
"""
from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

import pandas as pd

from .momentum import (
    CONFIG, apply_capital_reductions, drop_before_listing, intraday_signal, period_return, pick, schedule,
    simulate, stats, targets_from, total_signal,
)

ROOT = Path(__file__).resolve().parents[2]
LOCAL = ROOT / "local"
OUT = ROOT / "data" / "backtests" / "intraday-momentum"

# The two halves named in the failure conditions.
PERIODS = {"2019-2022": ("2019-01-01", "2022-12-31"), "2023-2026": ("2023-01-01", "2026-12-31")}


def load_prices(cfg) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Raw open and close, and adjusted open and close, one column per stock."""
    universe = pd.read_csv(LOCAL / "formo_universe.csv", dtype={"stock_id": str})
    rows = pd.read_csv(LOCAL / "formo_prices.csv", dtype={"stock_id": str}, parse_dates=["date"])
    # A row with a zero price is a day without a valid price, not a price of zero.
    rows = rows[(rows["open"] > 0) & (rows["close"] > 0) & (rows["close_adj"] > 0) & rows["stock_id"].isin(universe["stock_id"])]
    wide = {name: rows.pivot(index="date", columns="stock_id", values=name).sort_index() for name in ("open", "close", "close_adj")}

    listing = pd.read_csv(LOCAL / "formo_listing.csv", dtype={"stock_id": str}, parse_dates=["listing_date"]).set_index("stock_id")["listing_date"]
    unknown = sorted(set(universe["stock_id"]) - set(listing.dropna().index))
    if unknown:
        raise SystemExit(f"no listing date for {unknown}; decide what to do with them before running")
    wide = {name: drop_before_listing(table, listing, cfg.skip_after_listing) for name, table in wide.items()}

    reductions = pd.read_csv(LOCAL / "formo_capital_reductions.csv", dtype={"stock_id": str})
    adj_close = apply_capital_reductions(wide["close_adj"], reductions)
    for event in reductions.itertuples(index=False):
        change = adj_close[event.stock_id].dropna().pct_change()[pd.Timestamp(event.resume_date)]
        print(f"capital reduction {event.stock_id} {event.resume_date}: return that day after the fix {change:+.1%}")
    adj_open = wide["open"] * adj_close / wide["close"]
    return wide["open"], wide["close"], adj_open, adj_close


def near_limit_trades(holdings: pd.DataFrame, close: pd.DataFrame) -> dict:
    """How many buys and sells fell on a day the stock closed 9.5% or more from the previous close.

    At the daily limit there may be nobody to trade with, and the backtest assumes there always is.
    """
    change = close.ffill().pct_change()
    sets = {day: set(group["stock"]) for day, group in holdings.groupby("trade_day")}
    days = sorted(sets)
    buys = sells = at_limit_up = at_limit_down = 0
    for previous, day in zip([None] + days[:-1], days):
        before = sets[previous] if previous is not None else set()
        bought, sold = sets[day] - before, before - sets[day]
        buys, sells = buys + len(bought), sells + len(sold)
        at_limit_up += sum(change.loc[day, s] >= 0.095 for s in bought)
        at_limit_down += sum(change.loc[day, s] <= -0.095 for s in sold)
    return {"buys": buys, "sells": sells, "buys_near_limit_up": int(at_limit_up), "sells_near_limit_down": int(at_limit_down)}


def main() -> None:
    cfg = CONFIG
    open_, close, adj_open, adj_close = load_prices(cfg)
    days = adj_close.index

    intraday = targets_from(lambda day: intraday_signal(open_, close, day, cfg.lookback), days, cfg)
    plain = targets_from(lambda day: total_signal(adj_close, day, cfg.lookback), days, cfg)
    start = min(min(intraday), min(plain))
    intraday = {day: names for day, names in intraday.items() if day >= start}
    plain = {day: names for day, names in plain.items() if day >= start}

    strategy = simulate(intraday, adj_open, adj_close, cfg, start=start)
    control = simulate(intraday, adj_open, adj_close, cfg, sell_at_open=True, start=start)
    momentum = simulate(plain, adj_open, adj_close, cfg, start=start)

    listed = [s for s in adj_close.columns if pd.notna(adj_close.loc[start, s])]
    universe = simulate({start: listed}, adj_open, adj_close, cfg, start=start)
    # For reference only: every stock with enough history, back to equal weight each quarter.
    everyone = {}
    for signal_day, trade_day in schedule(days, cfg.trade_lag):
        eligible = pick(intraday_signal(open_, close, signal_day, cfg.lookback), len(adj_close.columns))
        if trade_day >= start and eligible:
            everyone[trade_day] = eligible
    rebalanced = simulate(everyone, adj_open, adj_close, cfg, start=start)

    bench = pd.read_csv(LOCAL / "bench_0050.csv", parse_dates=["date"]).set_index("date").sort_index()
    etf = bench[["close_adj"]].rename(columns={"close_adj": "0050"}).reindex(days).ffill()
    etf_hold = simulate({start: ["0050"]}, etf, etf, cfg, start=start, sell_tax_rate=cfg.etf_sell_tax_rate)

    runs = {
        "strategy": strategy, "open_sell_control": control, "plain_momentum": momentum,
        "universe_hold": universe, "universe_rebalanced": rebalanced, "bench_0050": etf_hold,
    }
    years = len(strategy.equity) / 252
    summary_runs = {}
    for name, run in runs.items():
        summary_runs[name] = {
            **stats(run.equity, cfg.initial_cash),
            "costs": round(run.costs),
            # Half of what was bought plus sold, against the average size of the account.
            "turnover_per_year": run.traded / 2 / float(run.equity.mean()) / years,
            "periods": {label: period_return(run.equity, a, b) for label, (a, b) in PERIODS.items()},
        }

    s, u, m = summary_runs["strategy"], summary_runs["universe_hold"], summary_runs["plain_momentum"]
    failures = {
        "did_not_beat_universe_hold": s["total_return"] <= u["total_return"],
        "did_not_beat_plain_momentum": s["total_return"] <= m["total_return"],
        "lost_to_universe_hold_in_a_period": any(s["periods"][p] < u["periods"][p] for p in PERIODS),
    }

    OUT.mkdir(parents=True, exist_ok=True)
    pd.DataFrame({name: run.equity.round(2) for name, run in runs.items()}).rename_axis("date").to_csv(OUT / "equity.csv")
    names = pd.read_csv(LOCAL / "formo_universe.csv", dtype={"stock_id": str}).set_index("stock_id")["name"]
    held = strategy.holdings.assign(name=strategy.holdings["stock"].map(names), value=strategy.holdings["value"].round(0))
    held[["trade_day", "stock", "name", "value"]].to_csv(OUT / "holdings.csv", index=False)
    summary = {
        "id": "intraday-momentum",
        "generated_at": pd.Timestamp.now(tz="Asia/Taipei").isoformat(timespec="seconds"),
        "period": {"from": start.date().isoformat(), "to": days[-1].date().isoformat()},
        "config": asdict(cfg),
        "universe": {"stocks": len(adj_close.columns), "with_price_on_first_day": len(listed)},
        "rebalances": len(intraday),
        "trades_near_price_limit": near_limit_trades(strategy.holdings, close),
        "runs": summary_runs,
        "failures": failures,
        "passed": not any(failures.values()),
    }
    (OUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")

    print(f"{summary['period']['from']} to {summary['period']['to']}, {len(intraday)} rebalances, {len(listed)} of {len(adj_close.columns)} stocks on day one")
    print(f"{'':20}{'total':>9}{'per year':>10}{'Sharpe':>8}{'max DD':>9}{'costs':>9}  " + "  ".join(PERIODS))
    for name, r in summary_runs.items():
        halves = "  ".join(f"{r['periods'][p]:+9.1%}" for p in PERIODS)
        print(f"{name:20}{r['total_return']:+9.1%}{r['annualized_return']:+10.1%}{r['sharpe']:8.2f}{r['max_drawdown']:+9.1%}{r['costs']:9,}  {halves}")
    print("trades near the daily price limit:", summary["trades_near_price_limit"])
    for reason, failed in failures.items():
        print(("FAIL " if failed else "ok   ") + reason)
    print("PASSED" if summary["passed"] else "FAILED: do not start paper trading this rule")


if __name__ == "__main__":
    main()
