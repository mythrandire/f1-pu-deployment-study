"""Export energy model data to JSON for the EnergyExplorer dashboard.

Reads Step 3 per-lap and per-sample energy data for a single circuit-year
and produces a JSON file consumed by research/dashboard/src/EnergyExplorer.jsx.

Usage:
    cd /Users/mithrandir/Projects/pu-deployment-study
    source .venv/bin/activate
    python research/export_energy_dashboard_data.py --circuit bahrain --year 2024

Prerequisites:
    Step 3 energy pipeline must have been run for the target circuit-year:
        python -m src.energy.pipeline --circuits <circuit> --seasons <year>
"""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parent.parent
ENERGY_DIR = PROJECT_ROOT / "data" / "processed" / "energy"
OUTPUT_PATH = PROJECT_ROOT / "research" / "energy_dashboard_data.json"


def find_median_energy_lap(lap_energy: pd.DataFrame, driver: str) -> int:
    """Find the lap whose total harvest is closest to the driver's median.

    Args:
        lap_energy: Per-lap energy DataFrame.
        driver: Driver abbreviation.

    Returns:
        Lap number of the median energy lap.
    """
    driver_laps = lap_energy[lap_energy["driver"] == driver].copy()
    median_harvest = driver_laps["total_harvest_j"].median()
    idx = (driver_laps["total_harvest_j"] - median_harvest).abs().idxmin()
    return int(driver_laps.loc[idx, "lap_number"])


def downsample_telemetry(tel: pd.DataFrame, target_points: int = 180) -> list[dict]:
    """Downsample per-sample energy telemetry to approximately target_points.

    Args:
        tel: Per-sample energy DataFrame for one driver-lap.
        target_points: Approximate number of output points.

    Returns:
        List of compact dicts with keys matching EnergyExplorer expectations.
    """
    step = max(1, len(tel) // target_points)
    sampled = tel.iloc[::step]

    has_soc_abs = "soc_abs_j" in tel.columns

    # Map phase names to compact codes
    phase_map = {
        "deploy_full": "dep",
        "deploy_partial": "dep",
        "harvest_brake": "har",
        "harvest_coast": "har",
        "neutral": "neu",
    }

    points = []
    for _, r in sampled.iterrows():
        point = {
            "d": round(float(r.distance), 1),
            "s": round(float(r.speed), 1),
            "t": round(float(r.throttle), 1),
            "b": int(r.brake) if isinstance(r.brake, (bool, np.bool_)) else int(bool(r.brake)),
            "g": int(r.gear),
            "x": round(float(r.x), 1),
            "y": round(float(r.y), 1),
            "z": str(r.zone_type)[0],  # 'c' for corner, 's' for straight
            "ph": phase_map.get(str(r.phase), "neu"),
            "mk": round(float(r.mguk_power_w) / 1000, 1),  # kW
            "ice": round(float(r.ice_power_w) / 1000, 1),   # kW
            "soc": round(float(r.soc_j) / 1000, 1),         # kJ
            "cd": round(float(r.cumulative_deploy_j) / 1000, 1),  # kJ
            "a": round(float(r.acceleration), 2),
        }
        if has_soc_abs:
            point["socM"] = round(float(r.soc_abs_j) / 1000, 1)  # kJ
        points.append(point)
    return points


def export_circuit_year(circuit: str, year: int) -> dict | None:
    """Export energy data for a single circuit-year.

    Args:
        circuit: Circuit key (e.g., 'bahrain').
        year: Season year.

    Returns:
        Dict matching EnergyExplorer JSON structure, or None if data missing.
    """
    lap_path = ENERGY_DIR / circuit / f"{year}_race_lap_energy.parquet"
    sample_path = ENERGY_DIR / circuit / f"{year}_race_energy.parquet"

    if not lap_path.exists():
        print(f"  Missing lap energy: {lap_path}")
        return None
    if not sample_path.exists():
        print(f"  Missing sample energy: {sample_path}")
        return None

    lap_energy = pd.read_parquet(lap_path)
    sample_energy = pd.read_parquet(sample_path)

    # Merge race SoC trace if available
    soc_trace_path = ENERGY_DIR / circuit / f"{year}_race_soc_trace.parquet"
    if soc_trace_path.exists():
        soc_trace = pd.read_parquet(soc_trace_path)
        # Merge soc_abs_j into sample_energy by matching on driver, lap_number, and row index within lap
        # Both DataFrames share the same structure, so merge on common columns
        soc_cols = ["driver", "lap_number", "distance", "time_s", "soc_abs_j"]
        available_cols = [c for c in soc_cols if c in soc_trace.columns]
        if "soc_abs_j" in soc_trace.columns:
            merge_keys = ["driver", "lap_number", "distance", "time_s"]
            sample_energy = sample_energy.merge(
                soc_trace[merge_keys + ["soc_abs_j"]],
                on=merge_keys,
                how="left",
            )
            print(f"  Merged race SoC trace: {soc_trace_path.name}")

    drivers = sorted(lap_energy["driver"].unique())

    # Summary statistics
    summary = {
        "circuit": circuit,
        "year": year,
        "num_drivers": len(drivers),
        "num_laps": len(lap_energy),
        "median_deploy_mj": round(lap_energy["total_deploy_j"].median() / 1e6, 3),
        "median_harvest_mj": round(lap_energy["total_harvest_j"].median() / 1e6, 3),
        "median_mguh_mj": round(lap_energy["mguh_implied_j"].median() / 1e6, 3),
        "cap_hit_rate": round(lap_energy["deployment_cap_hit"].mean() * 100, 1),
        "median_brake_harvest_mj": round(lap_energy["brake_harvest_j"].median() / 1e6, 3),
        "median_coast_harvest_mj": round(lap_energy["coast_harvest_j"].median() / 1e6, 3),
    }

    # Per-driver: median energy lap with telemetry
    driver_laps = {}
    for drv in drivers:
        lap_num = find_median_energy_lap(lap_energy, drv)
        lap_row = lap_energy[
            (lap_energy["driver"] == drv) & (lap_energy["lap_number"] == lap_num)
        ].iloc[0]

        tel = sample_energy[
            (sample_energy["driver"] == drv) & (sample_energy["lap_number"] == lap_num)
        ].sort_values("distance")

        driver_laps[drv] = {
            "lap_number": int(lap_num),
            "lap_summary": {
                "total_deploy_mj": round(lap_row["total_deploy_j"] / 1e6, 3),
                "total_harvest_mj": round(lap_row["total_harvest_j"] / 1e6, 3),
                "mguh_implied_mj": round(lap_row["mguh_implied_j"] / 1e6, 3),
                "deploy_pct": round(lap_row["deploy_pct"], 1),
                "harvest_pct": round(lap_row["harvest_pct"], 1),
                "cap_hit": bool(lap_row["deployment_cap_hit"]),
                "cap_hit_dist_m": round(lap_row["cap_hit_distance_m"], 1),
                "brake_harvest_mj": round(lap_row["brake_harvest_j"] / 1e6, 3),
                "coast_harvest_mj": round(lap_row["coast_harvest_j"] / 1e6, 3),
                "num_deploy_zones": int(lap_row["num_deploy_zones"]),
                "num_harvest_zones": int(lap_row["num_harvest_zones"]),
            },
            "telemetry": downsample_telemetry(tel),
        }

    # Per-driver lap energy time series (all laps)
    lap_energy_series = {}
    for drv in drivers:
        drv_laps = lap_energy[lap_energy["driver"] == drv].sort_values("lap_number")
        lap_energy_series[drv] = [
            {
                "n": int(r.lap_number),
                "dep": round(r.total_deploy_j / 1e6, 3),
                "har": round(r.total_harvest_j / 1e6, 3),
                "mgh": round(r.mguh_implied_j / 1e6, 3),
                "bh": round(r.brake_harvest_j / 1e6, 3),
                "ch": round(r.coast_harvest_j / 1e6, 3),
                "cap": bool(r.deployment_cap_hit),
            }
            for _, r in drv_laps.iterrows()
        ]

    return {
        "summary": summary,
        "drivers": drivers,
        "driver_laps": driver_laps,
        "lap_energy": lap_energy_series,
    }


def main() -> None:
    """Export energy dashboard data for a circuit-year."""
    parser = argparse.ArgumentParser(
        description="Export energy model data for the EnergyExplorer dashboard"
    )
    parser.add_argument(
        "--circuit", type=str, default="bahrain",
        help="Circuit key (default: bahrain)",
    )
    parser.add_argument(
        "--year", type=int, default=2024,
        help="Season year (default: 2024)",
    )
    parser.add_argument(
        "--output", type=str, default=None,
        help=f"Output path (default: {OUTPUT_PATH})",
    )
    args = parser.parse_args()

    output_path = Path(args.output) if args.output else OUTPUT_PATH

    print(f"Exporting energy dashboard data: {args.circuit} {args.year}")
    data = export_circuit_year(args.circuit, args.year)

    if data is None:
        print("ERROR: No data exported. Run the energy pipeline first.")
        return

    with open(output_path, "w") as f:
        json.dump(data, f)

    size_kb = output_path.stat().st_size / 1024
    print(f"Wrote {output_path} ({size_kb:.1f} KB)")
    print(f"  {data['summary']['num_drivers']} drivers, "
          f"{data['summary']['num_laps']} laps")
    print(f"  Median deploy: {data['summary']['median_deploy_mj']} MJ")
    print(f"  Median harvest: {data['summary']['median_harvest_mj']} MJ")


if __name__ == "__main__":
    main()
