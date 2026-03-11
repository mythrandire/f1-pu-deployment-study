"""Export processed telemetry to JSON for the telemetry_explorer.jsx dashboard.

Usage:
    source .venv/bin/activate
    python research/export_dashboard_data.py [--circuit bahrain] [--year 2024]

Without arguments, exports all available circuit-year combinations.
"""
import argparse
import json
from pathlib import Path

import pandas as pd


DATA_DIR = Path("data/processed/telemetry")
SUMMARY_DIR = Path("data/processed/summary")
OUTPUT_DIR = Path("research")

OFFICIAL_LENGTHS = {
    "bahrain": 5412, "silverstone": 5891, "suzuka": 5807,
    "catalunya": 4657, "spa": 7004, "melbourne": 5278,
    "abu_dhabi": 5281, "baku": 6003, "mexico_city": 4304, "china": 5451,
}


def export_circuit_year(circuit: str, year: int) -> dict:
    """Export a single circuit-year to a dashboard-ready dict."""
    tel_path = DATA_DIR / circuit / f"{year}_race_telemetry.parquet"
    lap_path = DATA_DIR / circuit / f"{year}_race_laps.parquet"

    if not tel_path.exists() or not lap_path.exists():
        return None

    t = pd.read_parquet(tel_path)
    l = pd.read_parquet(lap_path)

    drivers = sorted(l.driver.unique())

    # Fastest lap telemetry per driver (downsampled to ~100 points)
    fastest_laps = {}
    for d in drivers:
        dl = l[l.driver == d].sort_values("lap_time_s").iloc[0]
        tel = t[(t.driver == d) & (t.lap_number == int(dl.lap_number))]
        step = max(1, len(tel) // 100)
        sampled = tel.iloc[::step]
        fastest_laps[d] = {
            "lap_number": int(dl.lap_number),
            "lap_time_s": round(dl.lap_time_s, 3),
            "compound": dl.compound,
            "telemetry": [
                {
                    "d": round(r.distance, 1),
                    "s": round(r.speed, 1),
                    "t": round(r.throttle, 1),
                    "b": int(r.brake),
                    "g": int(r.gear),
                    "z": r.zone_type[0],
                    "x": round(r.x, 1),
                    "y": round(r.y, 1),
                    "a": round(r.acceleration, 2),
                }
                for _, r in sampled.iterrows()
            ],
        }

    # Lap time evolution per driver
    lap_times = {}
    for d in drivers:
        dl = l[l.driver == d].sort_values("lap_number")
        lap_times[d] = [
            {"n": int(r.lap_number), "t": round(r.lap_time_s, 3), "c": r.compound}
            for _, r in dl.iterrows()
        ]

    # Summary stats
    official_len = OFFICIAL_LENGTHS.get(circuit, 0)
    measured_len = round(
        t.groupby(["driver", "lap_number"]).distance.max().median(), 1
    )
    summary = {
        "circuit": circuit,
        "year": year,
        "official_length_m": official_len,
        "measured_length_m": measured_len,
        "num_clean_laps": len(l),
        "num_drivers": len(drivers),
        "avg_lap_time_s": round(l.lap_time_s.mean(), 3),
        "median_top_speed": round(
            t.groupby(["driver", "lap_number"]).speed.max().median(), 1
        ),
        "pct_full_throttle": round((t.throttle >= 98).mean() * 100, 1),
        "pct_braking": round(t.is_braking.mean() * 100, 1),
        "pct_drs_active": round(t.drs_active.mean() * 100, 1),
    }

    return {
        "summary": summary,
        "drivers": drivers,
        "fastest_laps": fastest_laps,
        "lap_times": lap_times,
    }


def main():
    parser = argparse.ArgumentParser(description="Export telemetry for dashboard")
    parser.add_argument("--circuit", type=str, help="Single circuit to export")
    parser.add_argument("--year", type=int, help="Single year to export")
    args = parser.parse_args()

    if args.circuit and args.year:
        pairs = [(args.circuit, args.year)]
    else:
        pairs = []
        for circuit_dir in sorted(DATA_DIR.iterdir()):
            if not circuit_dir.is_dir():
                continue
            circuit = circuit_dir.name
            for f in sorted(circuit_dir.glob("*_race_telemetry.parquet")):
                year = int(f.stem.split("_")[0])
                pairs.append((circuit, year))

    if not pairs:
        print("No data found. Run the pipeline first.")
        return

    all_data = {}
    for circuit, year in pairs:
        key = f"{circuit}_{year}"
        print(f"Exporting {key}...")
        data = export_circuit_year(circuit, year)
        if data:
            all_data[key] = data

    out_path = OUTPUT_DIR / "telemetry_dashboard_data.json"
    with open(out_path, "w") as f:
        json.dump(all_data, f)

    size_kb = out_path.stat().st_size / 1024
    print(f"\nWrote {out_path} ({size_kb:.1f} KB, {len(all_data)} circuit-years)")


if __name__ == "__main__":
    main()
