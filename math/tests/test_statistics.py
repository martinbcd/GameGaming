import math

import numpy as np
import pytest

from slot_math.evaluator import analytical_rtp, expected_free_spins
from slot_math.simulator import simulate
from slot_math.spec import load_spec

SPEC = load_spec()
BOUNDS = SPEC["mathBounds"]
Z_999 = 3.291


@pytest.fixture(scope="module")
def sim():
    return simulate(SPEC, rounds=500_000, seed=20261221)


def test_analytical_rtp_matches_spec_and_target():
    rtp = analytical_rtp(SPEC).total
    assert rtp == pytest.approx(BOUNDS["expectedAnalyticalRtp"], abs=1e-5)
    assert BOUNDS["targetRtpMin"] <= rtp <= BOUNDS["targetRtpMax"]


def test_free_spin_dp_without_retriggers_is_the_award():
    no_retrigger = np.array([1.0, 0, 0, 0, 0, 0])
    assert expected_free_spins(SPEC, no_retrigger, 10) == pytest.approx(10)
    assert expected_free_spins(SPEC, no_retrigger, 80) == pytest.approx(SPEC["maxFreeSpinsPerRound"])


def test_analytical_rtp_inside_simulated_ci(sim):
    # the analytical figure is uncapped, so compare it with the uncapped simulation
    half = Z_999 * sim.std_dev / math.sqrt(sim.rounds)
    assert abs(analytical_rtp(SPEC).total - sim.uncapped_rtp) <= half
    assert sim.simulated_rtp <= sim.uncapped_rtp
    if sim.cap_hit_count == 0:
        assert sim.simulated_rtp == sim.uncapped_rtp


def test_hit_frequency_in_bounds(sim):
    assert BOUNDS["minHitFrequency"] <= sim.hit_frequency <= BOUNDS["maxHitFrequency"]


def test_reel_stops_are_uniform(sim):
    assert all(p > 0.001 for p in sim.chi_square_p_values)
