"""Print the analytical and simulated math report: uv run python -m slot_math.report [--rounds N]."""

import argparse

from slot_math.evaluator import analytical_rtp
from slot_math.simulator import simulate
from slot_math.spec import load_spec


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=500_000, help="Monte Carlo rounds (0 skips simulation)")
    parser.add_argument("--seed", type=int, default=20261221)
    args = parser.parse_args()

    spec = load_spec()
    a = analytical_rtp(spec)
    bounds = spec["mathBounds"]
    print(f"spec {spec['id']} v{spec['version']}")
    print("analytical (exact, uncapped)")
    print(f"  base lines        {a.base_lines:.6f}")
    print(f"  base scatter      {a.base_scatter:.6f}")
    print(f"  free spins        {a.free_spins:.6f}  ({a.expected_free_spins:.4f} spins per base spin)")
    print(f"  bonus frequency   1 in {1 / a.bonus_frequency:.1f}")
    print(f"  TOTAL RTP         {a.total:.6f}  target [{bounds['targetRtpMin']}, {bounds['targetRtpMax']}]")
    print(f"  spec says         {bounds['expectedAnalyticalRtp']:.6f}")
    if args.rounds <= 0:
        return
    s = simulate(spec, args.rounds, args.seed)
    print(f"simulation ({s.rounds:,} rounds, seed {args.seed})")
    print(f"  RTP               {s.simulated_rtp:.6f}  99% CI [{s.ci_99_low:.6f}, {s.ci_99_high:.6f}]")
    print(f"  uncapped RTP      {s.uncapped_rtp:.6f}")
    print(f"  base / free spins {s.base_rtp:.6f} / {s.free_spin_rtp:.6f}")
    print(f"  std dev per round {s.std_dev:.3f}")
    print(
        f"  hit frequency     {s.hit_frequency:.4f}  target [{bounds['minHitFrequency']}, {bounds['maxHitFrequency']}]"
    )
    print(f"  bonus frequency   {s.bonus_frequency:.5f}")
    print(f"  max multiplier    {s.max_observed_multiplier:.1f}x  (cap hits: {s.cap_hit_count})")
    print(f"  reel chi2 p       {', '.join(f'{p:.3f}' for p in s.chi_square_p_values)}")


if __name__ == "__main__":
    main()
