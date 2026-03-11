"""Reference Model Baseline Validation.

Tests whether the Step 3 reference model's median speed profile, when
integrated forward, produces lap times consistent with actual observed
race times. This validates that the energy reconstruction outputs are
internally consistent and physically realistic.

Usage:
    cd /Users/mithrandir/Projects/pu-deployment-study
    source .venv/bin/activate
    python research/baseline_comparison.py
"""

import contextlib
import logging
import sys
from pathlib import Path

import numpy as np
import pandas as pd

# Ensure project root is on the path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

import src.derived.harvest as harvest_module
import src.derived.lap_sim as lap_sim_module
import src.derived.strategy as strategy_module
from src.derived.pipeline import (
    ALL_CIRCUITS,
    ALL_SEASONS,
    CIRCUIT_SEASONS,
    build_reference_profile,
    load_circuit_data,
)
from src.derived.harvest import compute_harvest_profile
from src.derived.straight_mode import compute_straight_mode_mask

logging.basicConfig(
    level=logging.WARNING,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

# 2022-2025 PU constants (SI units)
OLD_PU = {
    "ICE_MAX_POWER_W": 550_000.0,
    "MGUK_MAX_DEPLOY_W": 120_000.0,
    "MGUK_MAX_HARVEST_W": 120_000.0,
    "MGUK_COAST_HARVEST_W": 30_000.0,
    "CAR_MASS_KG": 850.0,
    "CDA_STRAIGHT": 0.95,   # DRS open
    "CDA_CORNER": 1.10,     # DRS closed
    "ETA_DRIVE": 0.92,
    "ETA_REGEN": 0.85,
    # Effectively unlimited energy (MGU-H replenishment)
    "ES_MAX_DEPLOY_J": 40_000_000.0,
    "INITIAL_SOC_J": 40_000_000.0,
    # Disable taper (not present in 2022-2025)
    "TAPER_START_KMH": 999.0,
    "TAPER_END_KMH": 1000.0,
}


@contextlib.contextmanager
def old_pu_constants():
    """Context manager that monkey-patches simulator modules with 2022-2025 constants.

    Restores original values on exit.
    """
    # Save originals
    originals = {}
    modules_attrs = {
        lap_sim_module: [
            "ICE_MAX_POWER_W", "MGUK_MAX_DEPLOY_W", "CAR_MASS_KG",
            "CDA_STRAIGHT", "CDA_CORNER", "ETA_DRIVE", "ES_MAX_DEPLOY_J",
        ],
        strategy_module: [
            "MGUK_MAX_DEPLOY_W", "MGUK_COAST_HARVEST_W", "ES_MAX_DEPLOY_J",
            "TAPER_START_KMH", "TAPER_END_KMH",
        ],
        harvest_module: [
            "MGUK_MAX_HARVEST_W", "MGUK_COAST_HARVEST_W", "ETA_REGEN",
        ],
    }

    for module, attrs in modules_attrs.items():
        originals[module] = {attr: getattr(module, attr) for attr in attrs}

    # Patch
    try:
        lap_sim_module.ICE_MAX_POWER_W = OLD_PU["ICE_MAX_POWER_W"]
        lap_sim_module.MGUK_MAX_DEPLOY_W = OLD_PU["MGUK_MAX_DEPLOY_W"]
        lap_sim_module.CAR_MASS_KG = OLD_PU["CAR_MASS_KG"]
        lap_sim_module.CDA_STRAIGHT = OLD_PU["CDA_STRAIGHT"]
        lap_sim_module.CDA_CORNER = OLD_PU["CDA_CORNER"]
        lap_sim_module.ETA_DRIVE = OLD_PU["ETA_DRIVE"]
        lap_sim_module.ES_MAX_DEPLOY_J = OLD_PU["ES_MAX_DEPLOY_J"]

        strategy_module.MGUK_MAX_DEPLOY_W = OLD_PU["MGUK_MAX_DEPLOY_W"]
        strategy_module.MGUK_COAST_HARVEST_W = OLD_PU["MGUK_COAST_HARVEST_W"]
        strategy_module.ES_MAX_DEPLOY_J = OLD_PU["ES_MAX_DEPLOY_J"]
        strategy_module.TAPER_START_KMH = OLD_PU["TAPER_START_KMH"]
        strategy_module.TAPER_END_KMH = OLD_PU["TAPER_END_KMH"]

        harvest_module.MGUK_MAX_HARVEST_W = OLD_PU["MGUK_MAX_HARVEST_W"]
        harvest_module.MGUK_COAST_HARVEST_W = OLD_PU["MGUK_COAST_HARVEST_W"]
        harvest_module.ETA_REGEN = OLD_PU["ETA_REGEN"]

        yield
    finally:
        # Restore
        for module, attrs in modules_attrs.items():
            for attr, val in originals[module].items():
                setattr(module, attr, val)


def format_laptime(seconds: float) -> str:
    """Convert seconds to m:ss.sss format."""
    minutes = int(seconds // 60)
    remainder = seconds - minutes * 60
    return f"{minutes}:{remainder:06.3f}"


def get_lap_time_range(circuit: str, year: int) -> dict | None:
    """Extract fastest lap and slowest representative driver pace for a circuit-year.

    Uses the 107% qualifying rule adapted for race pace:
    1. Find the fastest clean racing lap time.
    2. Compute 107% threshold: fastest * 1.07.
    3. For each driver, compute their average lap time across clean laps.
    4. Filter to drivers whose average is within the 107% threshold.
    5. The slowest representative pace is the highest driver average that
       passes the 107% filter.

    Args:
        circuit: Circuit key.
        year: Season year.

    Returns:
        Dict with fastest_s, slowest_driver_avg_s, n_drivers_107, count,
        or None if no data.
    """
    laps_path = PROJECT_ROOT / "data" / "processed" / "telemetry" / circuit / f"{year}_race_laps.parquet"
    if not laps_path.exists():
        return None

    laps = pd.read_parquet(laps_path)

    if "is_clean" in laps.columns:
        laps = laps[laps["is_clean"]]

    if "lap_time_s" not in laps.columns or "driver" not in laps.columns or len(laps) == 0:
        return None

    times = laps["lap_time_s"].dropna()
    if len(times) == 0:
        return None

    fastest_s = float(times.min())
    threshold_s = fastest_s * 1.07

    # Per-driver average lap time
    driver_avgs = laps.groupby("driver")["lap_time_s"].mean()

    # Filter to drivers within 107% threshold
    within_107 = driver_avgs[driver_avgs <= threshold_s]

    if len(within_107) == 0:
        # Fallback: use the fastest driver's average if nobody passes
        slowest_driver_avg_s = float(driver_avgs.min())
        n_drivers_107 = 1
    else:
        slowest_driver_avg_s = float(within_107.max())
        n_drivers_107 = len(within_107)

    return {
        "fastest_s": fastest_s,
        "slowest_driver_avg_s": slowest_driver_avg_s,
        "n_drivers_107": n_drivers_107,
        "count": len(times),
    }


def simulate_old_pu_lap(circuit: str) -> dict | None:
    """Run the forward simulator with 2022-2025 PU parameters for a circuit.

    Args:
        circuit: Circuit key.

    Returns:
        Dict with lap_time_s and diagnostics, or None if data unavailable.
    """
    data = load_circuit_data(circuit, project_root=PROJECT_ROOT)
    if data is None:
        return None

    try:
        ref_profile = build_reference_profile(data)
    except ValueError as e:
        logger.error("Failed to build reference profile for %s: %s", circuit, e)
        return None

    straight_mask = compute_straight_mode_mask(
        telemetry_laps=data["telemetry_laps"],
        lap_distance=data["lap_distance"],
        fallback_speed_mps=ref_profile["speed_mps"],
        fallback_throttle=ref_profile["throttle"],
    )

    harvest_profile = compute_harvest_profile(
        ref_profile["p_wheels"],
        ref_profile["phase"],
    )

    with old_pu_constants():
        result = lap_sim_module.simulate_lap(
            phase=ref_profile["phase"],
            ref_speed_mps=ref_profile["speed_mps"],
            straight_mode=straight_mask,
            harvest_profile=harvest_profile,
            lap_distance=data["lap_distance"],
            initial_soc_j=OLD_PU["INITIAL_SOC_J"],
            circuit_key=circuit,
            corner_speed_factor=1.0,
            braking_factor=1.0,
        )

    return {
        "lap_time_s": result.lap_time_s,
        "total_deploy_j": result.total_deploy_j,
        "total_harvest_j": result.total_harvest_j,
        "super_clip_frac": result.super_clip_distance_frac,
        "super_clip_drop_kmh": result.super_clip_speed_drop_kmh,
        "median_ref_time_s": data["median_lap_time_s"],
    }


def main() -> None:
    """Run baseline comparison and output results."""
    print("=" * 80)
    print("REFERENCE MODEL BASELINE VALIDATION: Median Profile vs Actual Lap Times")
    print("=" * 80)
    print()

    # Collect simulation results per circuit
    sim_results: dict[str, dict] = {}
    for circuit in ALL_CIRCUITS:
        print(f"Simulating {circuit}...", end=" ", flush=True)
        try:
            result = simulate_old_pu_lap(circuit)
            if result is not None:
                sim_results[circuit] = result
                print(f"{format_laptime(result['lap_time_s'])} "
                      f"(ref median: {format_laptime(result['median_ref_time_s'])})")
            else:
                print("SKIPPED (no data)")
        except Exception as e:
            print(f"ERROR: {e}")
            logger.exception("Simulation failed for %s", circuit)

    print()

    # Collect actual lap time ranges per circuit-year
    rows = []
    for circuit in ALL_CIRCUITS:
        seasons = CIRCUIT_SEASONS.get(circuit, ALL_SEASONS)
        sim = sim_results.get(circuit)

        for year in seasons:
            actual = get_lap_time_range(circuit, year)
            if actual is None:
                continue

            row = {
                "circuit": circuit,
                "year": year,
                "fastest_s": actual["fastest_s"],
                "slowest_driver_avg_s": actual["slowest_driver_avg_s"],
                "n_drivers_107": actual["n_drivers_107"],
                "n_laps": actual["count"],
                "simulated_s": sim["lap_time_s"] if sim else None,
                "sim_vs_fastest": (sim["lap_time_s"] - actual["fastest_s"]) if sim else None,
                "sim_vs_slowest_avg": (sim["lap_time_s"] - actual["slowest_driver_avg_s"]) if sim else None,
            }
            rows.append(row)

    # Format and print table
    header = (
        f"| {'Circuit':<14} | {'Year':>4} | {'Fastest Lap':>11} | "
        f"{'Slowest Avg':>11} | {'Simulated':>11} | "
        f"{'Sim-Fastest':>11} | {'Sim-SlowAvg':>11} |"
    )
    separator = "|" + "|".join(
        "-" * (len(col)) for col in header.split("|")[1:-1]
    ) + "|"

    table_lines = [header, separator]

    for row in rows:
        fastest = format_laptime(row["fastest_s"])
        slowest_avg = format_laptime(row["slowest_driver_avg_s"])
        simulated = format_laptime(row["simulated_s"]) if row["simulated_s"] else "N/A"

        if row["sim_vs_fastest"] is not None:
            vs_fast = f"{row['sim_vs_fastest']:+.3f}s"
        else:
            vs_fast = "N/A"

        if row["sim_vs_slowest_avg"] is not None:
            vs_slow_avg = f"{row['sim_vs_slowest_avg']:+.3f}s"
        else:
            vs_slow_avg = "N/A"

        line = (
            f"| {row['circuit']:<14} | {row['year']:>4} | {fastest:>11} | "
            f"{slowest_avg:>11} | {simulated:>11} | "
            f"{vs_fast:>11} | {vs_slow_avg:>11} |"
        )
        table_lines.append(line)

    table_text = "\n".join(table_lines)
    print(table_text)
    print()

    # Print simulation diagnostics
    print("\n--- Simulation Diagnostics (per circuit) ---")
    print(f"{'Circuit':<14} {'Sim Time':>10} {'Ref Median':>10} {'Delta':>8} "
          f"{'Deploy MJ':>10} {'Harvest MJ':>10} {'SuperClip%':>10} {'Drop km/h':>10}")
    for circuit, sim in sim_results.items():
        delta = sim["lap_time_s"] - sim["median_ref_time_s"]
        print(f"{circuit:<14} {format_laptime(sim['lap_time_s']):>10} "
              f"{format_laptime(sim['median_ref_time_s']):>10} "
              f"{delta:>+8.3f} "
              f"{sim['total_deploy_j']/1e6:>10.2f} "
              f"{sim['total_harvest_j']/1e6:>10.2f} "
              f"{sim['super_clip_frac']*100:>10.1f} "
              f"{sim['super_clip_drop_kmh']:>10.1f}")

    # Build markdown output
    md_lines = [
        "# Reference Model Baseline Validation",
        "",
        "## Purpose",
        "",
        "Does the Step 3 reference model's median speed profile, when integrated "
        "forward, produce lap times consistent with actual observed race times? "
        "This tests whether the energy reconstruction outputs are internally "
        "consistent and physically realistic.",
        "",
        "## Method",
        "",
        "- **Reference profile**: Step 3 median speed trace across all available "
        "years for each circuit",
        "- **Forward integration**: Lap simulator with 2022-2025 PU constants "
        "(ICE 550 kW, MGU-K 120 kW, mass 850 kg, CdA 1.10/0.95)",
        "- **corner_speed_factor**: 1.0 (same era, no scaling)",
        "- **MGU-H**: Modeled as unlimited energy (ES cap set to 40 MJ, "
        "preventing depletion)",
        "- **Taper**: Disabled (2022-2025 had no speed-based MGU-K taper)",
        "- **Actual laps**: Clean racing laps from telemetry data",
        "- **Slowest representative pace**: Highest per-driver average lap time "
        "within 107% of the fastest clean lap (F1 107% rule adapted for race pace). "
        "This gives the backmarker's typical speed without outlier contamination.",
        "",
        "## Caveats",
        "",
        "- The reference model uses a median speed profile across all years, so "
        "it cannot match any single year exactly",
        "- DRS zones use the union-of-activations approach (may over-count "
        "coverage at some circuits)",
        "- With corner_speed_factor=1.0 and unlimited energy, the simulator "
        "essentially reproduces the time implied by the median speed trace. "
        "The simulated time is purely a function of the speed trace and "
        "distance integration.",
        "",
        "## Results",
        "",
    ]
    md_lines.append(table_text)
    md_lines.append("")

    # Add diagnostics table
    md_lines.extend([
        "",
        "## Simulation Diagnostics",
        "",
        "| Circuit | Sim Time | Ref Median | Delta (s) | Deploy (MJ) | "
        "Harvest (MJ) | Super Clip % | Speed Drop (km/h) |",
        "|---------|----------|------------|-----------|-------------|"
        "--------------|--------------|-------------------|",
    ])
    for circuit, sim in sim_results.items():
        delta = sim["lap_time_s"] - sim["median_ref_time_s"]
        md_lines.append(
            f"| {circuit} | {format_laptime(sim['lap_time_s'])} | "
            f"{format_laptime(sim['median_ref_time_s'])} | "
            f"{delta:+.3f} | "
            f"{sim['total_deploy_j']/1e6:.2f} | "
            f"{sim['total_harvest_j']/1e6:.2f} | "
            f"{sim['super_clip_frac']*100:.1f} | "
            f"{sim['super_clip_drop_kmh']:.1f} |"
        )
    md_lines.append("")

    # Interpretation
    md_lines.extend([
        "",
        "## Interpretation",
        "",
        "The simulated time should fall within the race pace window "
        "(between fastest lap and slowest driver average) for most "
        "circuit-years, confirming the reference model's median speed "
        "profile is physically realistic.",
        "",
        "- **Sim-Fastest positive**: The median trace is slower than the "
        "best laps, as expected (median != fastest).",
        "- **Sim-SlowAvg negative**: The median trace is faster than the "
        "backmarker's typical pace, as expected.",
        "- **Sim within window**: The reference model produces lap times "
        "consistent with actual race pace -- the energy reconstruction "
        "is internally consistent.",
        "- **Sim outside window**: Indicates either an atypical race "
        "(rain, layout change) or a systematic issue in the distance-to-time "
        "integration.",
        "",
        "The 107% rule filters out off-track excursions and wheel-to-wheel "
        "anomalies that contaminated the previous P95 metric, giving a "
        "representative slow-but-legitimate race pace.",
        "",
    ])

    md_text = "\n".join(md_lines)

    output_path = PROJECT_ROOT / "research" / "baseline_comparison_results.md"
    output_path.write_text(md_text)
    print(f"\nResults saved to {output_path}")

    # Summary
    print(f"\nSummary: {len(sim_results)} circuits simulated, "
          f"{len(rows)} circuit-year actual data points")


if __name__ == "__main__":
    main()
