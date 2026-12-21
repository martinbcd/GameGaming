"""Replays identical reel stops through the TypeScript engine and the Python evaluator."""

import json
import shutil
import subprocess

import numpy as np

from slot_math.evaluator import play_round, stop_queue
from slot_math.spec import REPO_ROOT, SCATTER, WILD

PARITY_CLI = REPO_ROOT / "packages" / "slot-engine" / "dist" / "parity-cli.mjs"


def _stop_showing(strip: list[str], symbol: str, row: int) -> int:
    return (strip.index(symbol) - row) % len(strip)


def _stop_without_scatter(strip: list[str]) -> int:
    n = len(strip)
    return next(s for s in range(n) if SCATTER not in (strip[s], strip[(s + 1) % n], strip[(s + 2) % n]))


def _scatters(strips: list[list[str]], k: int) -> list[int]:
    return [_stop_showing(st, SCATTER, 0) if r < k else _stop_without_scatter(st) for r, st in enumerate(strips)]


def edge_cases(spec: dict) -> list[dict]:
    base, fs = spec["reelStrips"]["base"], spec["reelStrips"]["freeSpins"]
    bet = spec["allowedBetsPerLine"][0]
    max_fs = spec["maxFreeSpinsPerRound"]  # enough for a fully retriggered bonus, so the queue never runs dry
    wild_row1 = [_stop_showing(st, WILD, 1) for st in base]
    fs_wild_block = [next(i for i in range(len(st)) if st[i : i + 3] == [WILD] * 3) for st in fs]
    cases = [
        {"baseStops": [len(st) - 1 for st in base]},
        {"baseStops": wild_row1},
        {"baseStops": [*wild_row1[:4], _stop_showing(base[4], "SEVEN", 1)]},
        *({"baseStops": _scatters(base, k)} for k in (3, 4, 5)),
        {"baseStops": _scatters(base, 5), "freeSpinStops": [_scatters(fs, 5)] * max_fs},
        {"baseStops": _scatters(base, 3), "freeSpinStops": [fs_wild_block] * max_fs},
    ]
    filler = [[0] * 5] * max_fs  # scatter cases trigger free spins too
    return [{"betPerLine": bet, "freeSpinStops": filler, **c} for c in cases]


def random_cases(spec: dict, rounds: int = 10_000, seed: int = 12345) -> list[dict]:
    rng = np.random.default_rng(seed)
    base_len = np.array([len(st) for st in spec["reelStrips"]["base"]])
    fs_len = np.array([len(st) for st in spec["reelStrips"]["freeSpins"]])
    bets = spec["allowedBetsPerLine"]
    max_fs = spec["maxFreeSpinsPerRound"]
    return [
        {
            "betPerLine": int(bets[rng.integers(len(bets))]),
            "baseStops": rng.integers(0, base_len).tolist(),
            "freeSpinStops": rng.integers(0, fs_len, size=(max_fs, 5)).tolist(),
        }
        for _ in range(rounds)
    ]


def run_typescript(requests: list[dict]) -> list[dict]:
    node = shutil.which("node")
    if node is None or not PARITY_CLI.exists():
        raise RuntimeError(f"need node and {PARITY_CLI}; run 'pnpm run build:packages' first")
    payload = "".join(json.dumps(r) + "\n" for r in requests)
    proc = subprocess.run([node, str(PARITY_CLI)], input=payload, capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        raise RuntimeError(f"parity-cli failed: {proc.stderr}")
    return [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]


def run_python(spec: dict, request: dict) -> dict:
    stops = stop_queue([request["baseStops"], *request["freeSpinStops"]])
    return play_round(spec, stops, request["betPerLine"])


def mismatches(spec: dict, requests: list[dict]) -> list[str]:
    ts_results = run_typescript(requests)
    if len(ts_results) != len(requests):
        return [f"expected {len(requests)} results from TypeScript, got {len(ts_results)}"]
    return [
        f"request {i}: {json.dumps(req)}"
        for i, (req, ts) in enumerate(zip(requests, ts_results, strict=True))
        if run_python(spec, req) != ts
    ]
