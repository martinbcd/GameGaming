import copy

import pytest

from slot_math.spec import SCATTER, load_spec, scatter_gaps_ok, validate_spec

SPEC = load_spec()
EXPECTED_PAYLINES = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 0],
    [2, 1, 1, 1, 2], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
    [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 2, 0, 2, 0], [2, 0, 2, 0, 2], [0, 2, 2, 2, 0],
]  # fmt: skip
STRIPS = [(mode, r, strip) for mode, strips in SPEC["reelStrips"].items() for r, strip in enumerate(strips)]


def test_spec_is_valid():
    assert validate_spec(SPEC) == []


def test_paylines_are_the_fixed_twenty():
    assert SPEC["paylines"] == EXPECTED_PAYLINES


@pytest.mark.parametrize(("mode", "reel", "strip"), STRIPS, ids=[f"{m}-{r}" for m, r, _ in STRIPS])
def test_strip(mode, reel, strip):
    assert len(strip) >= 3
    assert set(strip) <= {s["id"] for s in SPEC["symbols"]}
    assert scatter_gaps_ok(strip)


def test_rejects_non_integer_payout():
    bad = copy.deepcopy(SPEC)
    bad["paytable"]["10"]["3"] = 5.5
    assert validate_spec(bad)


def test_rejects_close_scatters():
    bad = copy.deepcopy(SPEC)
    strip = [s for s in bad["reelStrips"]["base"][0] if s != SCATTER]
    bad["reelStrips"]["base"][0] = [SCATTER, strip[0], SCATTER, *strip[1:]]
    assert validate_spec(bad)


def test_rejects_out_of_range_payline():
    bad = copy.deepcopy(SPEC)
    bad["paylines"][0] = [3, 1, 1, 1, 1]
    assert validate_spec(bad)


def test_rejects_bool_in_payline():
    bad = copy.deepcopy(SPEC)
    bad["paylines"][0] = [True, 1, 1, 1, 1]
    assert validate_spec(bad)


def test_rejects_empty_paylines():
    bad = copy.deepcopy(SPEC)
    bad["paylines"] = []
    assert validate_spec(bad)


@pytest.mark.parametrize("key", ["freeSpinMultiplier", "maxWinMultiplier"])
def test_rejects_zero_positive_multipliers(key):
    bad = copy.deepcopy(SPEC)
    bad[key] = 0
    assert validate_spec(bad)
