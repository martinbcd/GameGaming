import pytest

from slot_math.parity import edge_cases, mismatches, random_cases, run_typescript
from slot_math.spec import load_spec

SPEC = load_spec()


def test_edge_cases_match():
    assert mismatches(SPEC, edge_cases(SPEC)) == []


def test_edge_cases_reach_the_caps():
    results = run_typescript(edge_cases(SPEC))
    assert any(len(r["freeSpins"]) == SPEC["maxFreeSpinsPerRound"] for r in results), "50 free spin cap not reached"
    assert any(r["capped"] for r in results), "max win cap not reached"


@pytest.mark.parametrize("seed", [12345])
def test_random_rounds_match(seed):
    assert mismatches(SPEC, random_cases(SPEC, 10_000, seed)) == []
