"""The rule must give the same answer for a day no matter what happens afterwards."""
import numpy as np
import pandas as pd

from paper_trader.strategy import hits, hold_at_close, plan_for_next_close, volume_ratio


def make_volume(n=600, seed=0):
    rng = np.random.default_rng(seed)
    v = rng.lognormal(mean=10, sigma=0.5, size=n)
    return pd.Series(v, index=pd.bdate_range("2020-01-01", periods=n))


def everything(volume):
    ratio = volume_ratio(volume, 20)
    hit = hits(volume, 2.0, 20)
    return pd.DataFrame({"ratio": ratio, "hit": hit, "hold": hold_at_close(hit, 5)})


def test_truncating_the_future_changes_nothing():
    volume = make_volume()
    full = everything(volume)
    rng = np.random.default_rng(1)
    for cut in rng.integers(30, len(volume), size=100):
        part = everything(volume.iloc[:cut])
        pd.testing.assert_frame_equal(full.iloc[:cut], part)       # ratios too, not only positions


def test_replacing_the_future_with_noise_changes_nothing():
    volume = make_volume()
    full = everything(volume)
    rng = np.random.default_rng(2)
    for cut in rng.integers(30, len(volume) - 1, size=100):
        noisy = volume.copy()
        noisy.iloc[cut:] = rng.lognormal(12, 1.0, size=len(volume) - cut)
        pd.testing.assert_frame_equal(full.iloc[:cut], everything(noisy).iloc[:cut])


def test_todays_volume_cannot_move_todays_holding():
    volume = make_volume()
    spiked = volume.copy()
    spiked.iloc[-1] *= 100
    hold_a = hold_at_close(hits(volume, 2.0, 20), 5)
    hold_b = hold_at_close(hits(spiked, 2.0, 20), 5)
    assert hold_a.iloc[-1] == hold_b.iloc[-1]


def test_timing_of_one_hit():
    idx = pd.bdate_range("2024-01-01", periods=40)
    volume = pd.Series(100.0, index=idx)
    t = 25
    volume.iloc[t] = 300.0                                          # three times the average
    hit = hits(volume, 2.0, 20)
    assert list(hit[hit].index) == [idx[t]]
    hold = hold_at_close(hit, 5)
    assert hold.iloc[t]                                             # still holding at the close of the hit day
    assert not hold.iloc[t + 1 : t + 6].any()                       # sold at the next close, out for five closes
    assert hold.iloc[t + 6]                                         # bought back
    assert plan_for_next_close(hit.iloc[: t + 1], 5) is False       # the plan made on the hit day
    assert plan_for_next_close(hit.iloc[: t + 6], 5) is True
