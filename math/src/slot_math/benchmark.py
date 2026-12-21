"""Statistical benchmark of the RTP, written as JSON for the web page.

uv run python -m slot_math.benchmark [--replications 100] [--rounds 1000000]

1. Exact: the RTP as a fraction (exact.exact_rtp), and brute force over every stop combination of
   one base spin and one free spin (exact.exhaustive), which must agree to the last digit.
2. Monte Carlo: R independent replications of n full rounds (independent PCG64 streams from one
   SeedSequence). If the exact RTP is right, the replication means are approximately normal around it:
   about 95% of the 95% confidence intervals must contain it (coverage), and the z-scores must look
   standard normal (Kolmogorov-Smirnov).
"""

import argparse
import json
import platform
import time
from fractions import Fraction
from pathlib import Path

import numpy as np
import scipy
from scipy.stats import binomtest, chisquare, kstest, norm

from slot_math.exact import exact_rtp, exhaustive
from slot_math.simulator import play_rounds
from slot_math.spec import REPO_ROOT, load_spec

OUT = REPO_ROOT / "apps" / "web" / "src" / "data" / "math-report.json"
SEED = 20261221
# round win as a multiple of total bet; buckets are 0, (0, 1), [1, 2), ... [500, cap]
EDGES = [1, 2, 5, 10, 20, 50, 100, 500]


def _dec(x: Fraction, digits: int = 12) -> str:
    """Fraction to a fixed decimal string without going through float."""
    scaled = round(x * 10**digits)
    return f"{scaled // 10**digits}.{scaled % 10**digits:0{digits}d}"


def _checkpoints(total: int) -> list[int]:
    pts = sorted({int(round(10 ** (e / 4))) for e in range(12, 4 * int(np.log10(total)) + 1)} | {total})
    return [p for p in pts if p <= total]


def run(replications: int, rounds: int, seed: int = SEED) -> dict:
    spec = load_spec()
    started = time.time()
    ex = exact_rtp(spec)
    exact = float(ex.total)
    brute = {mode: exhaustive(spec, mode) for mode in ("base", "freeSpins")}
    lines = len(spec["paylines"])

    by_symbol_base = ex.base_by_symbol
    by_symbol_fs = ex.fs_by_symbol
    fs_mult = spec["freeSpinMultiplier"]
    contributions = [
        {
            "symbol": s,
            "base": float(by_symbol_base[s]),
            "freeSpins": float(ex.expected_free_spins * fs_mult * by_symbol_fs[s]),
        }
        for s in spec["paytable"]
    ]
    fs_scatter = ex.fs_per_spin - fs_mult * sum(by_symbol_fs.values(), Fraction(0))
    contributions.append(
        {"symbol": "SCATTER", "base": float(ex.base_scatter), "freeSpins": float(ex.expected_free_spins * fs_scatter)}
    )

    total_rounds = replications * rounds
    checkpoints = _checkpoints(total_rounds)
    cursor = 0
    running_sum = 0
    convergence = []
    # Chan et al. pairwise update of mean and sum of squared deviations: stable over 1e8 rounds
    count_done = 0
    mean = m2 = mean_uncapped = m2_uncapped = 0.0
    hits = bonus = cap_hits = 0
    max_win = 0
    stop_counts = None
    bucket_count = np.zeros(len(EDGES) + 2, dtype=np.int64)
    bucket_win = np.zeros(len(EDGES) + 2, dtype=np.int64)
    win_counts = np.zeros(1, dtype=np.int64)  # histogram of capped round wins in betPerLine units
    reps = []
    for i, child in enumerate(np.random.SeedSequence(seed).spawn(replications)):
        r = play_rounds(spec, rounds, np.random.Generator(np.random.PCG64(child)))
        total = r.total
        x_uncapped = r.uncapped / lines
        mean_u, sd_u = float(x_uncapped.mean()), float(x_uncapped.std(ddof=1))
        half = 1.959964 * sd_u / np.sqrt(rounds)
        z_rep = (mean_u - exact) / (sd_u / np.sqrt(rounds))
        reps.append({"mean": mean_u, "z": z_rep, "covers": bool(abs(mean_u - exact) <= half)})

        cums = np.cumsum(total)
        while checkpoints and checkpoints[0] <= cursor + rounds:
            n = checkpoints.pop(0)
            convergence.append({"rounds": n, "rtp": (running_sum + int(cums[n - cursor - 1])) / (n * lines)})
        cursor += rounds
        running_sum += int(cums[-1])

        x = total / lines
        rep_mean = float(x.mean())
        rep_ss = float(((x - rep_mean) ** 2).sum())
        rep_ss_u = float(((x_uncapped - mean_u) ** 2).sum())
        new_count = count_done + rounds
        delta, delta_u = rep_mean - mean, mean_u - mean_uncapped
        mean += delta * rounds / new_count
        m2 += rep_ss + delta * delta * count_done * rounds / new_count
        mean_uncapped += delta_u * rounds / new_count
        m2_uncapped += rep_ss_u + delta_u * delta_u * count_done * rounds / new_count
        count_done = new_count
        hits += int((total > 0).sum())
        bonus += int(r.bonus.sum())
        cap_hits += int((r.uncapped >= r.cap).sum())
        max_win = max(max_win, int(total.max()))
        stop_counts = (
            r.stop_counts if stop_counts is None else [a + b for a, b in zip(stop_counts, r.stop_counts, strict=True)]
        )
        counts = np.bincount(total)
        if counts.size > win_counts.size:
            counts[: win_counts.size] += win_counts
            win_counts = counts
        else:
            win_counts[: counts.size] += counts
        bucket = np.where(total == 0, 0, 1 + np.searchsorted(np.array(EDGES) * lines, total, side="right"))
        bucket_count += np.bincount(bucket, minlength=bucket_count.size)
        bucket_win += np.bincount(bucket, weights=total, minlength=bucket_win.size).astype(np.int64)
        print(f"replication {i + 1}/{replications}: RTP {mean_u:.5f}", flush=True)

    n = total_rounds
    sd = float(np.sqrt(m2 / (n - 1))) if n > 1 else 0.0
    se = sd / np.sqrt(n)
    # exact RTP is uncapped, so test it against the uncapped mean (equal to the capped one while capHits is 0)
    se_uncapped = float(np.sqrt(m2_uncapped / (n - 1))) / np.sqrt(n) if n > 1 else 0.0
    z = (mean_uncapped - exact) / se_uncapped if se_uncapped > 0 else 0.0
    covered = sum(rep["covers"] for rep in reps)
    cov_ci = binomtest(covered, replications, 0.95).proportion_ci(0.95)
    cdf = np.cumsum(win_counts) / n

    def pct(q: float) -> float:
        return int(np.searchsorted(cdf, q)) / lines

    # every bonus trigger pays a scatter win, so a round wins exactly when its base spin wins
    exact_hit = Fraction(brute["base"].winning_combinations, brute["base"].combinations)
    bounds = [0, 0, *EDGES, spec["maxWinMultiplier"]]
    return {
        "spec": {
            "id": spec["id"],
            "version": spec["version"],
            "reels": spec["reels"],
            "rows": spec["rows"],
            "paylines": lines,
            "maxWinMultiplier": spec["maxWinMultiplier"],
            "freeSpinMultiplier": fs_mult,
            "maxFreeSpinsPerRound": spec["maxFreeSpinsPerRound"],
            "targetRtp": [spec["mathBounds"]["targetRtpMin"], spec["mathBounds"]["targetRtpMax"]],
        },
        "exact": {
            "rtp": _dec(ex.total, 15),
            "baseLines": float(ex.base_lines),
            "baseScatter": float(ex.base_scatter),
            "freeSpins": float(ex.total - ex.base),
            "freeSpinRtpPerSpin": float(ex.fs_per_spin),
            "expectedFreeSpinsPerTrigger": float(ex.expected_free_spins / ex.bonus_probability),
            "bonusProbability": float(ex.bonus_probability),
            "hitFrequency": float(exact_hit),
            "denominatorDigits": len(str(ex.total.denominator)),
            "contributions": contributions,
        },
        "exhaustive": {
            mode: {
                "combinations": b.combinations,
                "rtp": _dec(b.rtp(spec, mode), 15),
                "matchesExact": b.rtp(spec, mode) == (ex.base if mode == "base" else ex.fs_per_spin),
            }
            for mode, b in brute.items()
        },
        "simulation": {
            "rounds": n,
            "replications": replications,
            "roundsPerReplication": rounds,
            "seed": seed,
            "generator": "numpy PCG64, independent SeedSequence children",
            "rtp": mean,
            "stdDev": sd,
            "standardError": se,
            "ci95": [mean - 1.959964 * se, mean + 1.959964 * se],
            "ci99": [mean - 2.575829 * se, mean + 2.575829 * se],
            "z": z,
            "pValue": float(2 * norm.sf(abs(z))),
            "hitFrequency": hits / n,
            "bonusFrequency": bonus / n,
            "maxWin": max_win / lines,
            "capHits": cap_hits,
            "reelChiSquareP": [float(chisquare(c).pvalue) for c in stop_counts],
            "percentiles": {
                k: pct(q) for k, q in (("p50", 0.5), ("p90", 0.9), ("p99", 0.99), ("p999", 0.999), ("p9999", 0.9999))
            },
        },
        "replications": {
            "covered95": covered,
            "coverageCi": [cov_ci.low, cov_ci.high],
            "ksPValue": float(kstest([rep["z"] for rep in reps], "norm").pvalue),
            "means": [rep["mean"] for rep in reps],
        },
        "convergence": convergence,
        "distribution": [
            {"from": bounds[i], "to": bounds[i + 1], "probability": int(c) / n, "rtp": int(w) / (n * lines)}
            for i, (c, w) in enumerate(zip(bucket_count, bucket_win, strict=True))
        ],
        "environment": {
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "seconds": round(time.time() - started, 1),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--replications", type=int, default=100)
    parser.add_argument("--rounds", type=int, default=1_000_000, help="rounds per replication")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    report = run(args.replications, args.rounds)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    s, e, reps = report["simulation"], report["exact"], report["replications"]
    print(f"exact RTP {e['rtp']}  simulated {s['rtp']:.6f} +- {1.96 * s['standardError']:.6f} (z = {s['z']:.2f})")
    print(f"coverage {reps['covered95']}/{s['replications']}  KS p {reps['ksPValue']:.3f}")
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
