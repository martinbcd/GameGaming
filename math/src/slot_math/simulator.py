"""Vectorised Monte Carlo simulation of full rounds (base spin + free spins)."""

from dataclasses import dataclass

import numpy as np
from scipy.stats import chisquare

from slot_math.evaluator import payline_pay_tensor
from slot_math.spec import SCATTER, symbol_ids

CHUNK = 50_000


@dataclass(frozen=True)
class SimulationResult:
    rounds: int
    simulated_rtp: float
    uncapped_rtp: float
    std_dev: float
    ci_99_low: float
    ci_99_high: float
    base_rtp: float
    free_spin_rtp: float
    hit_frequency: float
    bonus_frequency: float
    max_observed_multiplier: float
    cap_hit_count: int
    chi_square_p_values: tuple[float, ...]


class _Spinner:
    """Evaluates many spins at once; all amounts are in units of betPerLine."""

    def __init__(self, spec: dict, rng: np.random.Generator) -> None:
        ids = symbol_ids(spec)
        idx = {s: i for i, s in enumerate(ids)}
        self.rng = rng
        self.n_symbols = len(ids)
        self.pay = payline_pay_tensor(spec).ravel()
        self.lines = np.array(spec["paylines"])
        self.scatter = idx[SCATTER]
        self.n_lines = len(spec["paylines"])
        scat = spec["scatterPayouts"]
        # indexed by visible scatter count (0..15); the spacing invariant keeps it <= 5
        none = {"totalBetMultiplier": 0, "freeSpins": 0}
        self.scatter_mult = np.array([scat.get(str(k), none)["totalBetMultiplier"] if k >= 3 else 0 for k in range(16)])
        self.scatter_fs = np.array([scat.get(str(k), none)["freeSpins"] if k >= 3 else 0 for k in range(16)])
        self.line_mult = {"base": 1, "freeSpins": spec["freeSpinMultiplier"]}
        self.strips = {
            mode: [np.array([idx[s] for s in strip], dtype=np.int64) for strip in strips]
            for mode, strips in spec["reelStrips"].items()
        }

    def spin(self, mode: str, n: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        strips = self.strips[mode]
        stops = np.stack([self.rng.integers(0, len(st), n) for st in strips], axis=1)
        grid = np.stack(
            [st[(stops[:, r, None] + np.arange(3)) % len(st)] for r, st in enumerate(strips)], axis=1
        )  # (n, reel, row)
        on_line = grid[:, np.arange(5)[None, :], self.lines]  # (n, line, reel)
        code = on_line[..., 0]
        for r in range(1, 5):
            code = code * self.n_symbols + on_line[..., r]
        lines_win = self.pay[code].sum(axis=1) * self.line_mult[mode]
        k = (grid == self.scatter).sum(axis=(1, 2))
        return stops, lines_win + self.scatter_mult[k] * self.n_lines, self.scatter_fs[k]


def simulate(spec: dict, rounds: int = 500_000, seed: int = 20261221) -> SimulationResult:
    sp = _Spinner(spec, np.random.default_rng(seed))
    max_fs = spec["maxFreeSpinsPerRound"]
    cap = sp.n_lines * spec["maxWinMultiplier"]
    base_parts, fs_parts, bonus_parts = [], [], []
    stop_counts = [np.zeros(len(st), dtype=np.int64) for st in sp.strips["base"]]

    for start in range(0, rounds, CHUNK):
        n = min(CHUNK, rounds - start)
        stops, base_win, awarded = sp.spin("base", n)
        for r, counts in enumerate(stop_counts):
            counts += np.bincount(stops[:, r], minlength=len(counts))
        total_awarded = np.minimum(awarded, max_fs)
        remaining = total_awarded.copy()
        fs_win = np.zeros(n, dtype=np.int64)
        while (active := np.flatnonzero(remaining > 0)).size:
            remaining[active] -= 1
            _, win, more = sp.spin("freeSpins", active.size)
            fs_win[active] += win
            added = np.minimum(more, max_fs - total_awarded[active])
            total_awarded[active] += added
            remaining[active] += added
        base_parts.append(base_win)
        fs_parts.append(fs_win)
        bonus_parts.append(awarded > 0)

    base_win = np.concatenate(base_parts)
    fs_win = np.concatenate(fs_parts)
    uncapped = base_win + fs_win
    # wins only grow during a round, so stopping at the cap equals min(total, cap)
    total = np.minimum(uncapped, cap) / sp.n_lines
    mean, std = float(total.mean()), float(total.std(ddof=1))
    half = 2.576 * std / np.sqrt(rounds)
    return SimulationResult(
        rounds=rounds,
        simulated_rtp=mean,
        uncapped_rtp=float(uncapped.mean() / sp.n_lines),
        std_dev=std,
        ci_99_low=mean - half,
        ci_99_high=mean + half,
        base_rtp=float(base_win.mean() / sp.n_lines),
        free_spin_rtp=float(fs_win.mean() / sp.n_lines),
        hit_frequency=float((total > 0).mean()),
        bonus_frequency=float(np.concatenate(bonus_parts).mean()),
        max_observed_multiplier=float(total.max()),
        cap_hit_count=int((uncapped >= cap).sum()),
        chi_square_p_values=tuple(float(chisquare(c).pvalue) for c in stop_counts),
    )
