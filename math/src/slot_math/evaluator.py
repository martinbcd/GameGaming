"""Independent Python implementation of the game rules plus the exact analytical RTP solver."""

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from functools import cache
from itertools import product

import numpy as np

from slot_math.spec import MODES, SCATTER, WILD, symbol_ids


def visible_grid(strips: list[list[str]], stops: list[int]) -> list[list[str]]:
    return [[strip[(s + i) % len(strip)] for i in range(3)] for strip, s in zip(strips, stops, strict=True)]


def _pay(spec: dict, symbol: str, count: int) -> int:
    return spec["paytable"][symbol][str(count)] if count >= 3 else 0


def evaluate_payline_symbols(spec: dict, symbols: tuple[str, ...] | list[str]) -> tuple[str, int, int] | None:
    """Returns (symbol, count, multiplier per betPerLine) before the line multiplier, or None."""
    wild_count = 0
    while wild_count < len(symbols) and symbols[wild_count] == WILD:
        wild_count += 1
    wild_mult = _pay(spec, WILD, wild_count)

    target = next((s for s in symbols if s != WILD), None)
    sub_count = sub_mult = 0
    if target is not None and target != SCATTER:
        while sub_count < len(symbols) and symbols[sub_count] in (target, WILD):
            sub_count += 1
        sub_mult = _pay(spec, target, sub_count)

    if wild_mult == 0 and sub_mult == 0:
        return None
    if wild_mult > sub_mult:
        return WILD, wild_count, wild_mult
    return target, sub_count, sub_mult


def evaluate_spin(spec: dict, mode: str, stops: list[int], bet_per_line: int) -> dict:
    grid = visible_grid(spec["reelStrips"][mode], stops)
    line_multiplier = spec["freeSpinMultiplier"] if mode == "freeSpins" else 1
    line_wins = []
    for i, rows in enumerate(spec["paylines"]):
        win = evaluate_payline_symbols(spec, [grid[r][row] for r, row in enumerate(rows)])
        if win:
            symbol, count, mult = win
            line_wins.append(
                {"lineIndex": i, "symbol": symbol, "count": count, "payout": mult * bet_per_line * line_multiplier}
            )
    scatter_count = sum(col.count(SCATTER) for col in grid)
    total_bet = bet_per_line * len(spec["paylines"])
    scatter_pay = spec["scatterPayouts"].get(str(scatter_count)) if scatter_count >= 3 else None
    scatter_win = scatter_pay["totalBetMultiplier"] * total_bet if scatter_pay else 0
    free_spins_awarded = scatter_pay["freeSpins"] if scatter_pay else 0
    return {
        "mode": mode,
        "stops": list(stops),
        "grid": grid,
        "lineWins": line_wins,
        "scatterCount": scatter_count,
        "scatterWin": scatter_win,
        "freeSpinsAwarded": free_spins_awarded,
        "spinWin": sum(w["payout"] for w in line_wins) + scatter_win,
    }


def play_round(spec: dict, next_stops: Callable[[str], list[int]], bet_per_line: int) -> dict:
    """next_stops(mode) returns the 5 reel stops for the next spin."""
    if bet_per_line not in spec["allowedBetsPerLine"]:
        raise ValueError(f"invalid betPerLine {bet_per_line}")
    total_bet = bet_per_line * len(spec["paylines"])
    cap = total_bet * spec["maxWinMultiplier"]
    max_fs = spec["maxFreeSpinsPerRound"]

    base = evaluate_spin(spec, "base", next_stops("base"), bet_per_line)
    running = base["spinWin"]
    capped = False
    total_awarded = min(base["freeSpinsAwarded"], max_fs)
    remaining = total_awarded
    free_spins = []
    if running >= cap:
        running, capped, remaining = cap, True, 0
    while remaining > 0:
        remaining -= 1
        fs = evaluate_spin(spec, "freeSpins", next_stops("freeSpins"), bet_per_line)
        free_spins.append(fs)
        running += fs["spinWin"]
        if fs["freeSpinsAwarded"] > 0:
            added = min(fs["freeSpinsAwarded"], max_fs - total_awarded)
            total_awarded += added
            remaining += added
        if running >= cap:
            running, capped = cap, True
            break
    return {
        "specId": spec["id"],
        "specVersion": spec["version"],
        "betPerLine": bet_per_line,
        "totalBet": total_bet,
        "totalWin": running,
        "capped": capped,
        "baseSpin": base,
        "freeSpins": free_spins,
    }


def stop_queue(stop_tuples: list[list[int]]) -> Callable[[str], list[int]]:
    it: Iterator[list[int]] = iter(stop_tuples)
    return lambda _mode: list(next(it))


# ---------------------------------------------------------------- analytical RTP


def payline_pay_tensor(spec: dict) -> np.ndarray:
    """Multiplier (per betPerLine, before line multiplier) for every 5-tuple of symbol indices, shape (S,)*5."""
    return _pay_tensor(_spec_key(spec), tuple(symbol_ids(spec)))


def _spec_key(spec: dict) -> tuple:
    return tuple(sorted((s, tuple(sorted(p.items()))) for s, p in spec["paytable"].items()))


@cache
def _pay_tensor(paytable_key: tuple, ids: tuple[str, ...]) -> np.ndarray:
    paytable = {s: dict(p) for s, p in paytable_key}
    mini = {"paytable": paytable}
    flat = np.zeros(len(ids) ** 5, dtype=np.int64)
    for n, combo in enumerate(product(ids, repeat=5)):
        win = evaluate_payline_symbols(mini, combo)
        if win:
            flat[n] = win[2]
    return flat.reshape((len(ids),) * 5)


def symbol_probabilities(spec: dict, mode: str) -> np.ndarray:
    """p[r, s] = count of symbol s on reel r / strip length."""
    ids = symbol_ids(spec)
    strips = spec["reelStrips"][mode]
    return np.array([[strip.count(s) / len(strip) for s in ids] for strip in strips])


def scatter_count_distribution(spec: dict, mode: str) -> np.ndarray:
    """Exact P(K = k), k = 0..5; valid because scatters are spaced >= 3 apart on every strip."""
    dist = np.array([1.0])
    for strip in spec["reelStrips"][mode]:
        q = 3 * strip.count(SCATTER) / len(strip)
        dist = np.convolve(dist, [1 - q, q])
    return dist


def _awarded(spec: dict, k: int) -> int:
    return spec["scatterPayouts"][str(k)]["freeSpins"] if k >= 3 else 0


def _expected_free_spins_table(spec: dict, p_fs: np.ndarray) -> np.ndarray:
    """E[u][n]: expected free spins still to play with u awarded so far and n remaining (n <= u <= C)."""
    cap = spec["maxFreeSpinsPerRound"]
    e = np.zeros((cap + 1, cap + 1))
    e[cap] = np.arange(cap + 1)
    p_no_retrigger = float(p_fs[:3].sum())
    retriggers = [(float(p_fs[k]), _awarded(spec, k)) for k in range(3, 6)]
    for u in range(cap - 1, -1, -1):
        rem_cap = cap - u
        for n in range(1, u + 1):
            total = 1.0 + p_no_retrigger * e[u][n - 1]
            for prob, award in retriggers:
                added = min(award, rem_cap)
                total += prob * e[u + added][n - 1 + added]
            e[u][n] = total
    return e


def expected_free_spins(spec: dict, p_fs: np.ndarray, awarded_by_base: int) -> float:
    """Expected free spins played in a bonus that starts with awarded_by_base spins."""
    start = min(awarded_by_base, spec["maxFreeSpinsPerRound"])
    return float(_expected_free_spins_table(spec, p_fs)[start][start])


@dataclass(frozen=True)
class AnalyticalRtp:
    base_lines: float
    base_scatter: float
    fs_lines: float
    fs_scatter: float
    expected_free_spins: float
    bonus_frequency: float

    @property
    def base(self) -> float:
        return self.base_lines + self.base_scatter

    @property
    def free_spins(self) -> float:
        return self.expected_free_spins * (self.fs_lines + self.fs_scatter)

    @property
    def total(self) -> float:
        return self.base + self.free_spins


def analytical_rtp(spec: dict) -> AnalyticalRtp:
    """Exact uncapped RTP in units of totalBet."""
    pay = payline_pay_tensor(spec)
    out = {}
    for mode in MODES:
        p = symbol_probabilities(spec, mode)
        # every payline picks one row per independent reel, so all lines share this EV
        ev_line = float(np.einsum("abcde,a,b,c,d,e->", pay, *p))
        line_mult = spec["freeSpinMultiplier"] if mode == "freeSpins" else 1
        dist = scatter_count_distribution(spec, mode)
        scatter_ev = sum(dist[k] * spec["scatterPayouts"][str(k)]["totalBetMultiplier"] for k in range(3, 6))
        # n_lines lines each paying ev_line * betPerLine, over totalBet = n_lines * betPerLine
        out[mode] = (ev_line * line_mult, float(scatter_ev), dist)
    base_dist, fs_dist = out["base"][2], out["freeSpins"][2]
    fs_table = _expected_free_spins_table(spec, fs_dist)
    cap = spec["maxFreeSpinsPerRound"]
    n_fs = sum(base_dist[k] * fs_table[min(_awarded(spec, k), cap)][min(_awarded(spec, k), cap)] for k in range(3, 6))
    return AnalyticalRtp(
        base_lines=out["base"][0],
        base_scatter=out["base"][1],
        fs_lines=out["freeSpins"][0],
        fs_scatter=out["freeSpins"][1],
        expected_free_spins=float(n_fs),
        bonus_frequency=float(base_dist[3:].sum()),
    )
