import json
from fractions import Fraction

import pytest

from slot_math.benchmark import OUT
from slot_math.evaluator import analytical_rtp
from slot_math.exact import exact_rtp, exhaustive
from slot_math.spec import load_spec

SPEC = load_spec()


@pytest.fixture(scope="module")
def exact():
    return exact_rtp(SPEC)


def test_rational_rtp_matches_float_solver(exact):
    a = analytical_rtp(SPEC)
    assert float(exact.total) == pytest.approx(a.total, abs=1e-15)
    assert float(exact.base_lines) == pytest.approx(a.base_lines, abs=1e-15)
    assert float(exact.bonus_probability) == pytest.approx(a.bonus_frequency, abs=1e-15)


@pytest.mark.parametrize("mode", ["base", "freeSpins"])
def test_brute_force_over_every_stop_combination_equals_exact(exact, mode):
    brute = exhaustive(SPEC, mode)
    assert brute.rtp(SPEC, mode) == (exact.base if mode == "base" else exact.fs_per_spin)
    if mode == "base":
        assert Fraction(brute.bonus_combinations, brute.combinations) == exact.bonus_probability


def test_published_report_matches_spec(exact):
    """The web page reads this file; rerun `python -m slot_math.benchmark` after changing the spec."""
    report = json.loads(OUT.read_text(encoding="utf-8"))
    assert report["spec"]["version"] == SPEC["version"]
    assert Fraction(report["exact"]["rtp"]) == round(exact.total, 15)
