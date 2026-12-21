"""Exact RTP in rational arithmetic, plus brute force over every base-game stop combination.

Both re-derive what evaluator.analytical_rtp computes in floating point, so a match is a proof
that the float figure is right (to the last bit we print), not an estimate.
"""

from dataclasses import dataclass
from fractions import Fraction
from itertools import product

import numpy as np

from slot_math.evaluator import evaluate_payline_symbols
from slot_math.spec import SCATTER, symbol_ids


@dataclass(frozen=True)
class ExactRtp:
    base_lines: Fraction
    base_scatter: Fraction
    fs_per_spin: Fraction
    expected_free_spins: Fraction
    bonus_probability: Fraction

    @property
    def base(self) -> Fraction:
        return self.base_lines + self.base_scatter

    @property
    def total(self) -> Fraction:
        return self.base + self.expected_free_spins * self.fs_per_spin


def line_ev_by_symbol(spec: dict, strips: list[list[str]]) -> dict[str, Fraction]:
    """E[line multiplier] split by paying symbol: sum over symbol 5-tuples of pay * prod p_r(symbol_r)."""
    ids = symbol_ids(spec)
    p = [{s: Fraction(strip.count(s), len(strip)) for s in ids} for strip in strips]
    out = {s: Fraction(0) for s in spec["paytable"]}
    for combo in product(ids, repeat=5):
        win = evaluate_payline_symbols(spec, combo)
        if win:
            prob = Fraction(1)
            for r, s in enumerate(combo):
                prob *= p[r][s]
            out[win[0]] += win[2] * prob
    return out


def _line_ev(spec: dict, strips: list[list[str]]) -> Fraction:
    return sum(line_ev_by_symbol(spec, strips).values(), Fraction(0))


def _scatter_dist(strips: list[list[str]]) -> list[Fraction]:
    dist = [Fraction(1)]
    for strip in strips:
        q = Fraction(3 * strip.count(SCATTER), len(strip))
        nxt = [Fraction(0)] * (len(dist) + 1)
        for k, v in enumerate(dist):
            nxt[k] += v * (1 - q)
            nxt[k + 1] += v * q
        dist = nxt
    return dist


def _scatter_ev(spec: dict, dist: list[Fraction]) -> Fraction:
    return sum((dist[k] * spec["scatterPayouts"][str(k)]["totalBetMultiplier"] for k in range(3, 6)), Fraction(0))


def _awarded(spec: dict, k: int) -> int:
    return spec["scatterPayouts"][str(k)]["freeSpins"] if k >= 3 else 0


def _expected_spins(spec: dict, p_fs: list[Fraction], start: int) -> Fraction:
    cap = spec["maxFreeSpinsPerRound"]
    e = [[Fraction(n) if u == cap else Fraction(0) for n in range(cap + 1)] for u in range(cap + 1)]
    for u in range(cap - 1, -1, -1):
        for n in range(1, u + 1):
            total = Fraction(1)
            for k in range(6):
                added = min(_awarded(spec, k), cap - u)
                total += p_fs[k] * e[u + added][n - 1 + added]
            e[u][n] = total
    start = min(start, cap)
    return e[start][start]


def exact_rtp(spec: dict) -> ExactRtp:
    """Same model as evaluator.analytical_rtp (uncapped, units of totalBet), with no rounding anywhere."""
    base, fs = spec["reelStrips"]["base"], spec["reelStrips"]["freeSpins"]
    base_dist, fs_dist = _scatter_dist(base), _scatter_dist(fs)
    n_fs = sum((base_dist[k] * _expected_spins(spec, fs_dist, _awarded(spec, k)) for k in range(3, 6)), Fraction(0))
    return ExactRtp(
        base_lines=_line_ev(spec, base),
        base_scatter=_scatter_ev(spec, base_dist),
        fs_per_spin=_line_ev(spec, fs) * spec["freeSpinMultiplier"] + _scatter_ev(spec, fs_dist),
        expected_free_spins=n_fs,
        bonus_probability=sum(base_dist[3:], Fraction(0)),
    )


@dataclass(frozen=True)
class Exhaustive:
    combinations: int
    line_win: int  # line multipliers (units of betPerLine, before the free spin multiplier), summed over all
    scatter_win: int  # scatter pays in units of betPerLine, summed over all
    winning_combinations: int
    bonus_combinations: int

    def rtp(self, spec: dict, mode: str) -> Fraction:
        """Exact RTP of one spin in this mode, units of totalBet."""
        mult = spec["freeSpinMultiplier"] if mode == "freeSpins" else 1
        return Fraction(self.line_win * mult + self.scatter_win, self.combinations * len(spec["paylines"]))


def exhaustive(spec: dict, mode: str = "base") -> Exhaustive:
    """Plays every stop combination of one spin once (prod of strip lengths) with integer sums."""
    ids = symbol_ids(spec)
    idx = {s: i for i, s in enumerate(ids)}
    strips = [np.array([idx[s] for s in st]) for st in spec["reelStrips"][mode]]
    windows = [np.stack([st[(np.arange(len(st)) + j) % len(st)] for j in range(3)], axis=1) for st in strips]
    pay = np.zeros(len(ids) ** 5, dtype=np.int64)
    for n, combo in enumerate(product(ids, repeat=5)):
        win = evaluate_payline_symbols(spec, combo)
        if win:
            pay[n] = win[2]
    lines = np.array(spec["paylines"])
    scat = spec["scatterPayouts"]
    n_lines = len(lines)
    scatter_pay = np.array([scat[str(k)]["totalBetMultiplier"] * n_lines if k >= 3 else 0 for k in range(6)])
    sc = idx[SCATTER]
    # reels 3-5 vary inside one numpy block; reels 1-2 are looped
    w2, w3, w4 = windows[2], windows[3], windows[4]
    g = np.stack(np.meshgrid(np.arange(len(w2)), np.arange(len(w3)), np.arange(len(w4)), indexing="ij"), -1).reshape(
        -1, 3
    )
    tail = np.stack([w2[g[:, 0]], w3[g[:, 1]], w4[g[:, 2]]], axis=1)  # (m, 3 reels, 3 rows)
    tail_scatters = (tail == sc).sum(axis=(1, 2))
    tail_rows = tail[:, np.arange(3)[None, :], lines[:, 2:]]  # (m, line, 3)
    tail_code = (tail_rows[..., 0] * len(ids) + tail_rows[..., 1]) * len(ids) + tail_rows[..., 2]
    line_total = scatter_total = wins = bonus = 0
    for a in windows[0]:
        for b in windows[1]:
            head = a[lines[:, 0]] * len(ids) + b[lines[:, 1]]  # (line,)
            code = head[None, :] * len(ids) ** 3 + tail_code
            k = tail_scatters + (a == sc).sum() + (b == sc).sum()
            line_win = pay[code].sum(axis=1)
            scatter_win = scatter_pay[k]
            line_total += int(line_win.sum())
            scatter_total += int(scatter_win.sum())
            wins += int(((line_win + scatter_win) > 0).sum())
            bonus += int((k >= 3).sum())
    return Exhaustive(int(np.prod([len(s) for s in strips])), line_total, scatter_total, wins, bonus)
