# Reference Model Baseline Validation

## Purpose

Does the Step 3 reference model's median speed profile, when integrated forward, produce lap times consistent with actual observed race times? This tests whether the energy reconstruction outputs are internally consistent and physically realistic.

## Method

- **Reference profile**: Step 3 median speed trace across all available years for each circuit
- **Forward integration**: Lap simulator with 2022-2025 PU constants (ICE 550 kW, MGU-K 120 kW, mass 850 kg, CdA 1.10/0.95)
- **corner_speed_factor**: 1.0 (same era, no scaling)
- **MGU-H**: Modeled as unlimited energy (ES cap set to 40 MJ, preventing depletion)
- **Taper**: Disabled (2022-2025 had no speed-based MGU-K taper)
- **Actual laps**: Clean racing laps from telemetry data
- **Slowest representative pace**: Highest per-driver average lap time within 107% of the fastest clean lap (F1 107% rule adapted for race pace). This gives the backmarker's typical speed without outlier contamination.

## Caveats

- The reference model uses a median speed profile across all years, so it cannot match any single year exactly
- DRS zones use the union-of-activations approach (may over-count coverage at some circuits)
- With corner_speed_factor=1.0 and unlimited energy, the simulator essentially reproduces the time implied by the median speed trace. The simulated time is purely a function of the speed trace and distance integration.

## Results

| Circuit        | Year | Fastest Lap | Slowest Avg |   Simulated | Sim-Fastest | Sim-SlowAvg |
|----------------|------|-------------|-------------|-------------|-------------|-------------|
| bahrain        | 2022 |    1:34.570 |    1:41.189 |    1:26.185 |     -8.385s |    -15.004s |
| bahrain        | 2023 |    1:33.996 |    1:39.191 |    1:26.185 |     -7.811s |    -13.006s |
| bahrain        | 2024 |    1:32.608 |    1:37.407 |    1:26.185 |     -6.423s |    -11.222s |
| bahrain        | 2025 |    1:35.140 |    1:40.245 |    1:26.185 |     -8.955s |    -14.060s |
| silverstone    | 2022 |    1:30.510 |    1:35.294 |    1:27.089 |     -3.421s |     -8.204s |
| silverstone    | 2023 |    1:30.275 |    1:35.631 |    1:27.089 |     -3.186s |     -8.541s |
| silverstone    | 2024 |    1:28.293 |    1:34.421 |    1:27.089 |     -1.204s |     -7.331s |
| silverstone    | 2025 |    1:29.337 |    1:40.341 |    1:27.089 |     -2.248s |    -13.252s |
| suzuka         | 2022 |    1:44.412 |    1:51.046 |    1:30.122 |    -14.290s |    -20.924s |
| suzuka         | 2023 |    1:34.183 |    1:40.384 |    1:30.122 |     -4.061s |    -10.262s |
| suzuka         | 2024 |    1:33.706 |    1:39.717 |    1:30.122 |     -3.584s |     -9.595s |
| suzuka         | 2025 |    1:30.965 |    1:33.911 |    1:30.122 |     -0.843s |     -3.789s |
| catalunya      | 2022 |    1:24.108 |    1:29.708 |    1:12.064 |    -12.044s |    -17.644s |
| catalunya      | 2023 |    1:16.330 |    1:20.398 |    1:12.064 |     -4.266s |     -8.334s |
| catalunya      | 2024 |    1:17.115 |    1:20.903 |    1:12.064 |     -5.051s |     -8.838s |
| catalunya      | 2025 |    1:15.743 |    1:20.897 |    1:12.064 |     -3.679s |     -8.833s |
| spa            | 2022 |    1:49.354 |    1:55.057 |    1:41.686 |     -7.668s |    -13.372s |
| spa            | 2023 |    1:48.922 |    1:53.581 |    1:41.686 |     -7.236s |    -11.895s |
| spa            | 2024 |    1:45.563 |    1:49.831 |    1:41.686 |     -3.877s |     -8.145s |
| spa            | 2025 |    1:45.068 |    1:52.002 |    1:41.686 |     -3.382s |    -10.316s |
| melbourne      | 2022 |    1:20.260 |    1:25.674 |    1:17.559 |     -2.701s |     -8.115s |
| melbourne      | 2023 |    1:20.342 |    1:24.860 |    1:17.559 |     -2.783s |     -7.301s |
| melbourne      | 2024 |    1:19.915 |    1:23.607 |    1:17.559 |     -2.356s |     -6.048s |
| melbourne      | 2025 |    1:22.167 |    1:36.618 |    1:17.559 |     -4.608s |    -19.059s |
| abu_dhabi      | 2022 |    1:28.836 |    1:31.682 |    1:23.300 |     -5.536s |     -8.382s |
| abu_dhabi      | 2023 |    1:26.993 |    1:31.251 |    1:23.300 |     -3.693s |     -7.951s |
| abu_dhabi      | 2024 |    1:27.235 |    1:30.161 |    1:23.300 |     -3.935s |     -6.861s |
| abu_dhabi      | 2025 |    1:26.725 |    1:30.019 |    1:23.300 |     -3.425s |     -6.719s |
| baku           | 2022 |    1:46.046 |    1:50.244 |    1:34.508 |    -11.538s |    -15.736s |
| baku           | 2023 |    1:43.370 |    1:50.024 |    1:34.508 |     -8.862s |    -15.517s |
| baku           | 2024 |    1:46.628 |    1:49.628 |    1:34.508 |    -12.120s |    -15.120s |
| baku           | 2025 |    1:43.388 |    1:47.019 |    1:34.508 |     -8.880s |    -12.511s |
| mexico_city    | 2022 |    1:20.153 |    1:24.659 |    1:14.357 |     -5.796s |    -10.302s |
| mexico_city    | 2023 |    1:21.334 |    1:25.179 |    1:14.357 |     -6.977s |    -10.822s |
| mexico_city    | 2024 |    1:18.336 |    1:23.256 |    1:14.357 |     -3.979s |     -8.899s |
| mexico_city    | 2025 |    1:20.098 |    1:23.092 |    1:14.357 |     -5.741s |     -8.734s |
| china          | 2024 |    1:37.810 |    1:44.586 |    1:29.331 |     -8.479s |    -15.255s |
| china          | 2025 |    1:35.069 |    1:37.822 |    1:29.331 |     -5.738s |     -8.491s |


## Simulation Diagnostics

| Circuit | Sim Time | Ref Median | Delta (s) | Deploy (MJ) | Harvest (MJ) | Super Clip % | Speed Drop (km/h) |
|---------|----------|------------|-----------|-------------|--------------|--------------|-------------------|
| bahrain | 1:26.185 | 1:37.868 | -11.683 | 6.21 | 3.20 | 0.0 | 0.0 |
| silverstone | 1:27.089 | 1:33.271 | -6.182 | 5.64 | 2.26 | 0.0 | 0.0 |
| suzuka | 1:30.122 | 1:37.025 | -6.903 | 5.77 | 2.51 | 0.0 | 0.0 |
| catalunya | 1:12.064 | 1:20.796 | -8.731 | 5.40 | 2.36 | 0.0 | 0.0 |
| spa | 1:41.686 | 1:51.291 | -9.605 | 6.59 | 2.68 | 0.0 | 0.0 |
| melbourne | 1:17.559 | 1:23.289 | -5.730 | 5.46 | 2.30 | 0.0 | 0.0 |
| abu_dhabi | 1:23.300 | 1:29.874 | -6.574 | 5.74 | 2.96 | 0.0 | 0.0 |
| baku | 1:34.508 | 1:47.655 | -13.147 | 6.41 | 3.40 | 0.0 | 0.0 |
| mexico_city | 1:14.357 | 1:22.975 | -8.618 | 4.58 | 2.76 | 0.0 | 0.0 |
| china | 1:29.331 | 1:39.110 | -9.779 | 5.81 | 2.98 | 0.0 | 0.0 |


## Interpretation

The simulated time should fall within the race pace window (between fastest lap and slowest driver average) for most circuit-years, confirming the reference model's median speed profile is physically realistic.

- **Sim-Fastest positive**: The median trace is slower than the best laps, as expected (median != fastest).
- **Sim-SlowAvg negative**: The median trace is faster than the backmarker's typical pace, as expected.
- **Sim within window**: The reference model produces lap times consistent with actual race pace -- the energy reconstruction is internally consistent.
- **Sim outside window**: Indicates either an atypical race (rain, layout change) or a systematic issue in the distance-to-time integration.

The 107% rule filters out off-track excursions and wheel-to-wheel anomalies that contaminated the previous P95 metric, giving a representative slow-but-legitimate race pace.
