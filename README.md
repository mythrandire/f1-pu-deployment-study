# F1 Power Unit Energy Deployment Study (2026 Regulations)

A simulation SDK for modeling how strategic energy deployment affects lap times under the 2026 F1 Power Unit regulations. The 2026 PU combines a 400 kW ICE with a 350 kW MGU-K (no MGU-H), making energy deployment strategy significantly more impactful than the current 550 kW ICE + 120 kW MGU-K formula.

The study uses 2022-2025 telemetry data from 10 circuits to build empirical speed profiles, then projects forward to 2026 PU characteristics to estimate naive-strategy reference lap times.

## Target Circuits

Bahrain, Silverstone, Suzuka, Catalunya, Spa, Melbourne, Abu Dhabi, Baku, Mexico City, China

## Environment Setup

Requires Python 3.12.12 (managed via pyenv).

```bash
# Verify Python version
python --version  # should show 3.12.12

# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

## Pipeline Steps

Run these in order. Each step depends on the output of the previous one.

### Step 2: Telemetry Download and Processing

Downloads race telemetry from FastF1 for all 10 circuits (2022-2025), cleans and validates it, and saves processed parquet files.

```bash
# All circuits and seasons
python -m src.telemetry.pipeline

# Specific circuit and season
python -m src.telemetry.pipeline --circuits bahrain --seasons 2024
```

**Output:** `data/processed/telemetry/{circuit}/{year}_race_telemetry.parquet` and `_race_laps.parquet`

### Step 3: Reference Energy Model (2022-2025 PU)

Applies force balance, power decomposition, and energy tracking to reconstruct the energy deployment pattern for each lap using 2022-2025 PU parameters (ICE 550 kW, MGU-K 120 kW).

```bash
# All circuits
python -m src.energy.pipeline

# Specific circuit and season
python -m src.energy.pipeline --circuits bahrain --seasons 2024

# Debug logging
python -m src.energy.pipeline --log-level DEBUG
```

**Output:** `data/processed/energy/{circuit}/{year}_race_energy.parquet` and `_race_lap_energy.parquet`

### Step 4: Derived Model (2026 PU)

Adapts the reference model to 2026 PU parameters (ICE 400 kW, MGU-K 350 kW, no MGU-H). Produces a naive-strategy reference lap time for each circuit.

```bash
# All circuits
python -m src.derived.pipeline

# Specific circuits
python -m src.derived.pipeline --circuits bahrain melbourne

# Dry run (no file output)
python -m src.derived.pipeline --no-save --log-level DEBUG
```

**Output:** `data/processed/derived/{circuit}/` (reference lap, harvest estimate, simulation summary)

## Running Tests

```bash
source .venv/bin/activate
pytest
```

Test coverage spans all three pipeline steps: telemetry processing, energy model, and derived model.

## Research and Analysis

Analysis scripts, interactive dashboards, and trend analysis are in the `research/` directory. See `research/README.md` for detailed instructions on each script and the interactive dashboard.

Key scripts:
- `research/baseline_comparison.py` -- validates reference model against actual lap times
- `research/export_dashboard_data.py` -- exports telemetry data for the interactive dashboard
- `research/export_energy_dashboard_data.py` -- exports energy data for the interactive dashboard
- `research/energy_trend_analysis.ipynb` -- Jupyter notebook analyzing year-over-year energy trends

## Directory Structure

```
src/
  telemetry/          Step 2: telemetry download and processing
  energy/             Step 3: reference energy model (2022-2025 PU)
  derived/            Step 4: derived model (2026 PU)
tests/                pytest test suite for all modules
data/
  processed/
    telemetry/        Cleaned telemetry parquet files
    energy/           Energy model output parquet files
    derived/          Derived model output files
    summary/          Cross-circuit summary files
research/
  dashboard/          React + Vite interactive dashboard
  *.py                Analysis and export scripts
  *.ipynb             Jupyter notebooks
  *.json              Generated dashboard data files
progress/             Design docs and completion reports per step
review/               Racing Director review summaries
requests/             Documents requesting user action
```

## Domain Context

- **2026 PU:** ICE 400 kW + MGU-K 350 kW, no MGU-H
- **Energy Store:** max delta SoC = 4 MJ per lap (~11.4s continuous deploy at 350 kW)
- **Aero modes:** Straight mode (CdA ~0.72 m^2) replaces DRS; Corner mode (CdA ~0.91 m^2)
- **Reference data:** 2022-2025 seasons (ICE 550 kW + MGU-K 120 kW + MGU-H)
- **Out of scope:** Tire wear, fuel load, track surface composition
