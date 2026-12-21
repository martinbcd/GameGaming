"""Load and validate the shared slot spec (the single source of truth)."""

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC_PATH = REPO_ROOT / "packages" / "slot-engine" / "specs" / "classic-5x3.v1.json"

WILD = "WILD"
SCATTER = "SCATTER"
MODES = ("base", "freeSpins")


def load_spec(path: Path = SPEC_PATH) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def symbol_ids(spec: dict) -> list[str]:
    return [s["id"] for s in spec["symbols"]]


def _is_count(v: object) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v >= 0


def scatter_gaps_ok(strip: list[str]) -> bool:
    """True when every pair of circularly adjacent scatters is at least 3 apart."""
    pos = [i for i, s in enumerate(strip) if s == SCATTER]
    if len(pos) < 2:
        return True
    return all((pos[(i + 1) % len(pos)] - p) % len(strip) >= 3 for i, p in enumerate(pos))


def validate_spec(spec: dict) -> list[str]:
    """Mirror of the TypeScript Zod schema; returns a list of problems (empty when valid)."""
    errors: list[str] = []
    ids = symbol_ids(spec)
    if len(set(ids)) != len(ids):
        errors.append("duplicate symbol ids")
    flags = {s["id"]: s for s in spec["symbols"]}
    if not flags.get(WILD, {}).get("isWild"):
        errors.append("missing WILD symbol")
    if not flags.get(SCATTER, {}).get("isScatter"):
        errors.append("missing SCATTER symbol")
    if spec["rows"] != 3 or spec["reels"] != 5:
        errors.append("grid must be 5x3")
    for key in ("freeSpinMultiplier", "maxWinMultiplier"):
        if not (_is_count(spec[key]) and spec[key] > 0):
            errors.append(f"{key} must be a positive integer")
    if not _is_count(spec["maxFreeSpinsPerRound"]):
        errors.append("maxFreeSpinsPerRound must be a non-negative integer")
    if not spec["allowedBetsPerLine"] or not all(_is_count(b) and b > 0 for b in spec["allowedBetsPerLine"]):
        errors.append("allowedBetsPerLine must be positive integers")
    lines = spec["paylines"]
    if not lines:
        errors.append("paylines must not be empty")
    if len({tuple(line) for line in lines}) != len(lines):
        errors.append("duplicate paylines")
    for line in lines:
        if len(line) != 5 or not all(_is_count(r) and r <= 2 for r in line):
            errors.append(f"invalid payline {line}")
    expected_paytable = {i for i in ids if i != SCATTER}
    if set(spec["paytable"]) != expected_paytable:
        errors.append("paytable must cover exactly the non-scatter symbols")
    for sym, pays in spec["paytable"].items():
        if set(pays) != {"3", "4", "5"} or not all(_is_count(v) for v in pays.values()):
            errors.append(f"paytable {sym} must have integer pays for 3, 4, 5")
    for k in ("3", "4", "5"):
        sp = spec["scatterPayouts"].get(k, {})
        if not (_is_count(sp.get("totalBetMultiplier")) and _is_count(sp.get("freeSpins"))):
            errors.append(f"scatterPayouts {k} must be integers")
    for mode in MODES:
        strips = spec["reelStrips"][mode]
        if len(strips) != 5:
            errors.append(f"{mode} needs 5 strips")
        for r, strip in enumerate(strips):
            if len(strip) < 3:
                errors.append(f"{mode} reel {r} is shorter than 3")
            unknown = set(strip) - set(ids)
            if unknown:
                errors.append(f"{mode} reel {r} has unknown symbols {sorted(unknown)}")
            if not scatter_gaps_ok(strip):
                errors.append(f"{mode} reel {r} has scatters closer than 3")
    return errors
