"""Exact RTP in rational arithmetic, plus brute force over every base-game stop combination.

Both re-derive what evaluator.analytical_rtp computes in floating point, so a match is a proof
that the float figure is right (to the last bit we print), not an estimate.
"""

import math
from dataclasses import dataclass
from fractions import Fraction
from itertools import product

import numpy as np

from slot_math.evaluator import evaluate_payline_symbols, payline_pay_tensor
from slot_math.spec import SCATTER, symbol_ids


@dataclass(frozen=True)
class ExactRtp:
    base_lines: Fraction
    base_scatter: Fraction
    fs_per_spin: Fraction
    expected_free_spins: Fraction
    bonus_probability: Fraction
    base_by_symbol: dict[str, Fraction]
    fs_by_symbol: dict[str, Fraction]

    @property
    def base(self) -> Fraction:
        return self.base_lines + self.base_scatter

    @property
    def total(self) -> Fraction:
        return self.base + self.expected_free_spins * self.fs_per_spin


def line_ev_by_symbol(spec: dict, strips: list[list[str]]) -> dict[str, Fraction]:
    """E[line multiplier] split by paying symbol: sum over symbol 5-tuples of pay * prod p_r(symbol_r)."""
    ids = symbol_ids(spec)
    counts = [{s: strip.count(s) for s in ids} for strip in strips]
    denom = math.prod(len(strip) for strip in strips)
    # integer numerators over one shared denominator: exact, and no Fraction inside the loop
    numerators = dict.fromkeys(spec["paytable"], 0)
    c0, c1, c2, c3, c4 = counts
    for combo in product(ids, repeat=5):
        w = c0[combo[0]] * c1[combo[1]] * c2[combo[2]] * c3[combo[3]] * c4[combo[4]]
        if w == 0:
            continue
        win = evaluate_payline_symbols(spec, combo)
        if win:
            numerators[win[0]] += win[2] * w
    return {s: Fraction(num, denom) for s, num in numerators.items()}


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


def _expected_spins_table(spec: dict, p_fs: list[Fraction]) -> list[list[Fraction]]:
    """E[u][n]: expected free spins still to play with u awarded so far and n remaining (n <= u <= C)."""
    cap = spec["maxFreeSpinsPerRound"]
    e = [[Fraction(n) if u == cap else Fraction(0) for n in range(cap + 1)] for u in range(cap + 1)]
    p_no_retrigger = sum(p_fs[:3], Fraction(0))
    retriggers = [(p_fs[k], _awarded(spec, k)) for k in range(3, 6)]
    for u in range(cap - 1, -1, -1):
        rem_cap = cap - u
        for n in range(1, u + 1):
            total = Fraction(1) + p_no_retrigger * e[u][n - 1]
            for prob, award in retriggers:
                added = min(award, rem_cap)
                total += prob * e[u + added][n - 1 + added]
            e[u][n] = total
    return e


def exact_rtp(spec: dict) -> ExactRtp:
    """Same model as evaluator.analytical_rtp (uncapped, units of totalBet), with no rounding anywhere."""
    base, fs = spec["reelStrips"]["base"], spec["reelStrips"]["freeSpins"]
    base_dist, fs_dist = _scatter_dist(base), _scatter_dist(fs)
    fs_table = _expected_spins_table(spec, fs_dist)
    cap = spec["maxFreeSpinsPerRound"]
    n_fs = sum(
        (base_dist[k] * fs_table[min(_awarded(spec, k), cap)][min(_awarded(spec, k), cap)] for k in range(3, 6)),
        Fraction(0),
    )
    base_by_sym = line_ev_by_symbol(spec, base)
    fs_by_sym = line_ev_by_symbol(spec, fs)
    return ExactRtp(
        base_lines=sum(base_by_sym.values(), Fraction(0)),
        base_scatter=_scatter_ev(spec, base_dist),
        fs_per_spin=sum(fs_by_sym.values(), Fraction(0)) * spec["freeSpinMultiplier"] + _scatter_ev(spec, fs_dist),
        expected_free_spins=n_fs,
        bonus_probability=sum(base_dist[3:], Fraction(0)),
        base_by_symbol=base_by_sym,
        fs_by_symbol=fs_by_sym,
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
    n_sym = len(ids)
    idx = {s: i for i, s in enumerate(ids)}
    strips = [np.array([idx[s] for s in st], dtype=np.int32) for st in spec["reelStrips"][mode]]
    lines = np.array(spec["paylines"], dtype=np.int32)
    n_lines = len(lines)
    sc = idx[SCATTER]
    # identical 3-row windows on a reel play identically, so each unique window is weighted by how often it occurs
    u_codes: list[np.ndarray] = []
    u_scats: list[np.ndarray] = []
    u_counts: list[np.ndarray] = []
    for r, st in enumerate(strips):
        win = np.stack([st[(np.arange(len(st)) + j) % len(st)] for j in range(3)], axis=1)
        u_win, cnt = np.unique(win, axis=0, return_counts=True)
        u_codes.append((u_win[:, lines[:, r]] * n_sym ** (4 - r)).astype(np.int32))  # (windows, line)
        u_scats.append((u_win == sc).sum(axis=1).astype(np.int8))
        u_counts.append(cnt.astype(np.int64))

    pay = payline_pay_tensor(spec).ravel().astype(np.int32)
    scat = spec["scatterPayouts"]
    scatter_pay = np.array([scat[str(k)]["totalBetMultiplier"] * n_lines if k >= 3 else 0 for k in range(6)])

    # reels 3-5 vary inside one numpy block; reels 1-2 are looped
    i2, i3, i4 = (g.ravel() for g in np.meshgrid(*(np.arange(len(c)) for c in u_counts[2:]), indexing="ij"))
    tail_code = u_codes[2][i2] + u_codes[3][i3] + u_codes[4][i4]  # (m, line)
    tail_scatters = u_scats[2][i2] + u_scats[3][i3] + u_scats[4][i4]
    tail_w = u_counts[2][i2] * u_counts[3][i3] * u_counts[4][i4]
    line_total = scatter_total = wins = bonus = 0
    for a_code, a_sc, a_cnt in zip(u_codes[0], u_scats[0], u_counts[0], strict=True):
        for b_code, b_sc, b_cnt in zip(u_codes[1], u_scats[1], u_counts[1], strict=True):
            pair_w = int(a_cnt) * int(b_cnt)
            k = tail_scatters + (a_sc + b_sc)
            line_win = pay[tail_code + (a_code + b_code)].sum(axis=1, dtype=np.int64)
            scatter_win = scatter_pay[k]
            line_total += int(line_win @ tail_w) * pair_w
            scatter_total += int(scatter_win @ tail_w) * pair_w
            wins += int(tail_w[(line_win + scatter_win) > 0].sum()) * pair_w
            bonus += int(tail_w[k >= 3].sum()) * pair_w
    return Exhaustive(math.prod(len(s) for s in strips), line_total, scatter_total, wins, bonus)
