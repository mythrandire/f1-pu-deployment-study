import { useState, useMemo } from "react";

// NOTE: In production, load from telemetry_dashboard_data.json via fetch().
// For Val Town / standalone use, paste the JSON export inline.
// To regenerate: source .venv/bin/activate && python3 research/export_dashboard_data.py
import ALL_DATA from "../../telemetry_dashboard_data.json";

const COMPOUND_COLORS = { SOFT: "#ff3333", MEDIUM: "#ffcc00", HARD: "#eee", INTERMEDIATE: "#44cc44", WET: "#3399ff" };
const DATASET_KEYS = Object.keys(ALL_DATA).sort();

function MiniChart({ data, xKey, yKey, color, w = 320, h = 80, fillArea, yMin: yMinProp, yMax: yMaxProp, highlights, label, unit }) {
  if (!data || !data.length) return null;
  const xs = data.map(d => d[xKey]), ys = data.map(d => d[yKey]);
  const xMn = Math.min(...xs), xMx = Math.max(...xs);
  const yMn = yMinProp ?? Math.min(...ys), yMx = yMaxProp ?? Math.max(...ys);
  const m = { l: 40, r: 8, t: 16, b: 20 }, cw = w - m.l - m.r, ch = h - m.t - m.b;
  const sx = v => m.l + (xMx === xMn ? cw / 2 : ((v - xMn) / (xMx - xMn)) * cw);
  const sy = v => m.t + ch - (yMx === yMn ? ch / 2 : ((v - yMn) / (yMx - yMn)) * ch);

  const path = data.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[xKey]).toFixed(1)},${sy(p[yKey]).toFixed(1)}`).join(" ");
  const area = path + ` L${sx(xs[xs.length - 1]).toFixed(1)},${(m.t + ch).toFixed(1)} L${sx(xs[0]).toFixed(1)},${(m.t + ch).toFixed(1)} Z`;

  // Y-axis ticks
  const yTicks = 4;
  const yStep = (yMx - yMn) / yTicks;

  return (
    <div style={{ marginBottom: 8 }}>
      {label && <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 2, fontFamily: "monospace" }}>{label}</div>}
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
        <defs>
          <linearGradient id={`g-${yKey}-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.2" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {/* Y-axis labels */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = yMn + i * yStep;
          return (
            <text key={i} x={m.l - 4} y={sy(val) + 3} textAnchor="end" fontSize="7" fill="#444" fontFamily="monospace">
              {val % 1 === 0 ? val : val.toFixed(1)}
            </text>
          );
        })}
        {/* Grid lines */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = yMn + i * yStep;
          return <line key={i} x1={m.l} y1={sy(val)} x2={m.l + cw} y2={sy(val)} stroke="#1a1a1a" strokeWidth="0.5" />;
        })}
        {/* Zone highlights */}
        {highlights && highlights.map((seg, i) => (
          <rect key={i} x={sx(seg.start)} y={m.t} width={sx(seg.end) - sx(seg.start)} height={ch} fill={seg.color} opacity={0.08} />
        ))}
        {fillArea && <path d={area} fill={`url(#g-${yKey}-${color.replace("#", "")})`} />}
        <path d={path} fill="none" stroke={color} strokeWidth="1.5" />
        {/* Value at end */}
        <text x={w - 4} y={14} textAnchor="end" fontSize="10" fill={color} fontFamily="monospace" fontWeight="600">
          {ys[ys.length - 1].toFixed(yKey === "a" ? 1 : 0)}{unit || ""}
        </text>
      </svg>
    </div>
  );
}

function TrackMap({ telemetry, w = 300, h = 300, colorBy }) {
  if (!telemetry || !telemetry.length) return null;
  const xs = telemetry.map(p => p.x), ys = telemetry.map(p => p.y);
  const xMn = Math.min(...xs), xMx = Math.max(...xs), yMn = Math.min(...ys), yMx = Math.max(...ys);
  const xRange = xMx - xMn || 1, yRange = yMx - yMn || 1;
  const scale = Math.min((w - 40) / xRange, (h - 40) / yRange);
  const ox = (w - xRange * scale) / 2, oy = (h - yRange * scale) / 2;
  const tx = v => ox + (v - xMn) * scale;
  const ty = v => h - (oy + (v - yMn) * scale); // flip Y

  const getColor = (p) => {
    if (colorBy === "zone") return p.z === "s" ? "#44ff44" : "#ffaa00";
    if (colorBy === "speed") {
      const sMin = 50, sMax = 340;
      const ratio = Math.max(0, Math.min(1, (p.s - sMin) / (sMax - sMin)));
      const r = Math.round(255 * ratio), b = Math.round(255 * (1 - ratio));
      return `rgb(${r},40,${b})`;
    }
    if (colorBy === "throttle") {
      const ratio = p.t / 100;
      return `rgb(${Math.round(50 + 205 * ratio)},${Math.round(205 * ratio)},50)`;
    }
    if (colorBy === "gear") {
      const colors = ["#3366ff", "#33aaff", "#33ddaa", "#66dd33", "#ccdd33", "#ffaa33", "#ff5533", "#ff2222"];
      return colors[Math.min(p.g - 1, 7)] || "#888";
    }
    return "#888";
  };

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
      {telemetry.map((p, i) => {
        if (i === 0) return null;
        const prev = telemetry[i - 1];
        return (
          <line key={i} x1={tx(prev.x)} y1={ty(prev.y)} x2={tx(p.x)} y2={ty(p.y)}
            stroke={getColor(p)} strokeWidth="2.5" strokeLinecap="round" />
        );
      })}
      {/* Start/Finish marker */}
      <circle cx={tx(telemetry[0].x)} cy={ty(telemetry[0].y)} r="4" fill="#ff1801" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}

function Stat({ value, label, accent }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontFamily: "monospace", fontSize: 20, fontWeight: 700, color: accent || "#fff", lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontFamily: "monospace", fontSize: 8, color: "#555", textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function LapTimeChart({ lapTimes, drivers, selectedDriver, w = 680, h = 200 }) {
  const allTimes = drivers.flatMap(d => lapTimes[d].map(l => l.t));
  const allLaps = drivers.flatMap(d => lapTimes[d].map(l => l.n));
  const tMin = Math.min(...allTimes), tMax = Math.max(...allTimes);
  const nMin = Math.min(...allLaps), nMax = Math.max(...allLaps);
  const m = { l: 50, r: 12, t: 14, b: 24 }, cw = w - m.l - m.r, ch = h - m.t - m.b;
  const sx = n => m.l + ((n - nMin) / (nMax - nMin)) * cw;
  const sy = t => m.t + ch - ((t - tMin) / (tMax - tMin)) * ch;

  const driverColors = {};
  const palette = ["#ff1801", "#00d4ff", "#44ff44", "#ffaa00", "#ff66cc", "#8866ff", "#ff8844", "#66dddd", "#dddd44", "#dd66ff"];
  drivers.forEach((d, i) => { driverColors[d] = palette[i % palette.length]; });

  const yTicks = 5;
  const yStep = (tMax - tMin) / yTicks;

  return (
    <div>
      <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 4, fontFamily: "monospace" }}>
        Lap Times — All Drivers
      </div>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
        {/* Grid */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = tMin + i * yStep;
          return (
            <g key={i}>
              <line x1={m.l} y1={sy(val)} x2={m.l + cw} y2={sy(val)} stroke="#1a1a1a" strokeWidth="0.5" />
              <text x={m.l - 4} y={sy(val) + 3} textAnchor="end" fontSize="7" fill="#444" fontFamily="monospace">{val.toFixed(1)}s</text>
            </g>
          );
        })}
        {/* X-axis labels */}
        {[nMin, Math.round((nMin + nMax) / 2), nMax].map(n => (
          <text key={n} x={sx(n)} y={h - 4} textAnchor="middle" fontSize="7" fill="#444" fontFamily="monospace">L{n}</text>
        ))}
        {/* Driver traces */}
        {drivers.map(d => {
          const laps = lapTimes[d];
          const isSelected = d === selectedDriver;
          const opacity = selectedDriver ? (isSelected ? 1 : 0.15) : 0.6;
          const strokeW = isSelected ? 2 : 1;
          const path = laps.map((l, i) => `${i === 0 ? "M" : "L"}${sx(l.n).toFixed(1)},${sy(l.t).toFixed(1)}`).join(" ");
          return <path key={d} d={path} fill="none" stroke={driverColors[d]} strokeWidth={strokeW} opacity={opacity} />;
        })}
        {/* Selected driver label */}
        {selectedDriver && lapTimes[selectedDriver] && (() => {
          const last = lapTimes[selectedDriver][lapTimes[selectedDriver].length - 1];
          return <text x={sx(last.n) + 4} y={sy(last.t) + 3} fontSize="8" fill={driverColors[selectedDriver]} fontFamily="monospace" fontWeight="600">{selectedDriver}</text>;
        })()}
      </svg>
      {/* Legend */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
        {drivers.map(d => (
          <span key={d} style={{ fontFamily: "monospace", fontSize: 8, color: driverColors[d], opacity: selectedDriver ? (d === selectedDriver ? 1 : 0.3) : 1, cursor: "pointer" }}>
            {d}
          </span>
        ))}
      </div>
    </div>
  );
}

function CompoundBreakdown({ lapTimes, driver }) {
  const laps = lapTimes[driver] || [];
  const compounds = [...new Set(laps.map(l => l.c))];
  const stats = compounds.map(c => {
    const cl = laps.filter(l => l.c === c);
    const times = cl.map(l => l.t);
    return {
      compound: c,
      count: cl.length,
      best: Math.min(...times).toFixed(3),
      avg: (times.reduce((a, b) => a + b, 0) / times.length).toFixed(3),
      worst: Math.max(...times).toFixed(3),
    };
  });
  return (
    <div>
      <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 6, fontFamily: "monospace" }}>
        Tyre Compound Breakdown — {driver}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {stats.map(s => (
          <div key={s.compound} style={{ flex: 1, background: "#0d0d0d", borderRadius: 4, padding: "8px 10px", border: `1px solid ${COMPOUND_COLORS[s.compound]}33` }}>
            <div style={{ fontFamily: "monospace", fontSize: 10, fontWeight: 600, color: COMPOUND_COLORS[s.compound], marginBottom: 4 }}>{s.compound}</div>
            <div style={{ fontFamily: "monospace", fontSize: 8, color: "#888", lineHeight: 1.8 }}>
              <div>Laps: <span style={{ color: "#ccc" }}>{s.count}</span></div>
              <div>Best: <span style={{ color: "#4f4" }}>{s.best}s</span></div>
              <div>Avg: <span style={{ color: "#ccc" }}>{s.avg}s</span></div>
              <div>Worst: <span style={{ color: "#f44" }}>{s.worst}s</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [datasetKey, setDatasetKey] = useState(DATASET_KEYS[0]);
  const DATA = ALL_DATA[datasetKey];
  const [selectedDriver, setSelectedDriver] = useState(DATA.drivers[0]);
  const [trackColorBy, setTrackColorBy] = useState("speed");

  // Reset driver when switching datasets
  const switchDataset = (key) => {
    setDatasetKey(key);
    setSelectedDriver(ALL_DATA[key].drivers[0]);
  };

  const s = DATA.summary;
  const lap = DATA.fastest_laps[selectedDriver];
  const tel = lap.telemetry;

  // Compute DRS zone segments for highlight overlays
  const drsZones = useMemo(() => {
    const zones = [];
    let inZone = false, start = 0;
    tel.forEach(p => {
      if (p.z === "s" && !inZone) { inZone = true; start = p.d; }
      if (p.z !== "s" && inZone) { inZone = false; zones.push({ start, end: p.d, color: "#44ff44" }); }
    });
    if (inZone) zones.push({ start, end: tel[tel.length - 1].d, color: "#44ff44" });
    return zones;
  }, [tel]);

  return (
    <div style={{ minHeight: "100vh", background: "#080808", color: "#d0d0d0", fontFamily: "'Segoe UI',system-ui,sans-serif", padding: "20px 12px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <div style={{ width: 3, height: 20, background: "#ff1801", borderRadius: 1 }} />
            <h1 style={{ fontFamily: "monospace", fontSize: 15, fontWeight: 700, color: "#fff", margin: 0 }}>
              TELEMETRY EXPLORER · {s.circuit.toUpperCase()} {s.year}
            </h1>
          </div>
          <p style={{ fontSize: 11, color: "#555", margin: "4px 0 0 11px", lineHeight: 1.5 }}>
            Processed telemetry from the energy deployment pipeline. {s.num_clean_laps} clean laps across {s.num_drivers} drivers.
          </p>
        </div>

        {/* Circuit/Year selector */}
        {DATASET_KEYS.length > 1 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
            {DATASET_KEYS.map(key => {
              const d = ALL_DATA[key].summary;
              const label = `${d.circuit.replace("_", " ")} ${d.year}`;
              return (
                <button key={key} onClick={() => switchDataset(key)} style={{
                  background: datasetKey === key ? "#ff1801" : "#161616",
                  color: datasetKey === key ? "#fff" : "#888",
                  border: "1px solid " + (datasetKey === key ? "#ff1801" : "#222"),
                  fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
                  borderRadius: 3, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em",
                }}>
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Summary stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 8, padding: 14, background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", marginBottom: 14 }}>
          <Stat value={s.num_clean_laps} label="Clean Laps" />
          <Stat value={s.num_drivers} label="Drivers" />
          <Stat value={s.avg_lap_time_s.toFixed(1) + "s"} label="Avg Lap" accent="#00d4ff" />
          <Stat value={s.median_top_speed + ""} label="Med. Top Speed" accent="#ff1801" />
          <Stat value={s.pct_full_throttle + "%"} label="Full Throttle" accent="#44ff44" />
          <Stat value={s.pct_braking + "%"} label="Braking" accent="#ffaa00" />
        </div>

        {/* Driver selector */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {DATA.drivers.map(d => {
            const fl = DATA.fastest_laps[d];
            return (
              <button key={d} onClick={() => setSelectedDriver(d)} style={{
                background: selectedDriver === d ? "#ff1801" : "#161616",
                color: selectedDriver === d ? "#fff" : "#888",
                border: "1px solid " + (selectedDriver === d ? "#ff1801" : "#222"),
                fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
                borderRadius: 3, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em",
              }}>
                {d} · {fl.lap_time_s}s
              </button>
            );
          })}
        </div>

        {/* Selected driver info */}
        <div style={{ background: "#0f0f0f", border: "1px solid #1a1a1a", borderRadius: 6, padding: 12, marginBottom: 14, fontSize: 11, color: "#777", lineHeight: 1.6 }}>
          <span style={{ color: "#ccc", fontWeight: 600 }}>{selectedDriver}</span> — Fastest lap: <span style={{ color: "#44ff44" }}>{lap.lap_time_s}s</span> (Lap {lap.lap_number}, {lap.compound})
        </div>

        {/* Track map + telemetry traces */}
        <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 12, marginBottom: 14 }}>
          {/* Track map */}
          <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 12 }}>
            <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 6, fontFamily: "monospace" }}>
              Track Map
            </div>
            <div style={{ display: "flex", gap: 0, border: "1px solid #333", borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
              {["speed", "zone", "throttle", "gear"].map(mode => (
                <button key={mode} onClick={() => setTrackColorBy(mode)} style={{
                  flex: 1,
                  background: trackColorBy === mode ? "#222" : "transparent",
                  color: trackColorBy === mode ? "#fff" : "#555",
                  border: "none", fontFamily: "monospace", fontSize: 8, padding: "4px 2px",
                  cursor: "pointer", textTransform: "uppercase",
                  borderRight: mode !== "gear" ? "1px solid #333" : "none",
                }}>
                  {mode}
                </button>
              ))}
            </div>
            <TrackMap telemetry={tel} w={276} h={240} colorBy={trackColorBy} />
            <div style={{ fontFamily: "monospace", fontSize: 8, color: "#444", marginTop: 4, textAlign: "center" }}>
              {trackColorBy === "speed" && "Blue = slow · Red = fast"}
              {trackColorBy === "zone" && "Green = straight (DRS) · Orange = corner"}
              {trackColorBy === "throttle" && "Dark = off throttle · Green = full throttle"}
              {trackColorBy === "gear" && "Blue = low gear · Red = high gear"}
            </div>
          </div>

          {/* Telemetry traces */}
          <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 12 }}>
            <MiniChart data={tel} xKey="d" yKey="s" color="#00d4ff" label="Speed (km/h)" unit=" km/h" fillArea w={410} h={80} highlights={drsZones} yMin={0} />
            <MiniChart data={tel} xKey="d" yKey="t" color="#44ff44" label="Throttle (%)" unit="%" fillArea w={410} h={60} highlights={drsZones} yMin={0} yMax={100} />
            <MiniChart data={tel} xKey="d" yKey="g" color="#ffaa00" label="Gear" unit="" w={410} h={50} yMin={1} yMax={8} highlights={drsZones} />
            <MiniChart data={tel} xKey="d" yKey="a" color="#ff66cc" label="Acceleration (m/s²)" unit="" fillArea w={410} h={60} highlights={drsZones} />
          </div>
        </div>

        {/* Lap times chart */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14, marginBottom: 14 }}>
          <LapTimeChart lapTimes={DATA.lap_times} drivers={DATA.drivers} selectedDriver={selectedDriver} w={730} h={200} />
        </div>

        {/* Compound breakdown */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14, marginBottom: 14 }}>
          <CompoundBreakdown lapTimes={DATA.lap_times} driver={selectedDriver} />
        </div>

        {/* Data quality footer */}
        <div style={{ padding: "10px 12px", background: "#0a0a0a", borderRadius: 4, border: "1px solid #151515", fontSize: 9, fontFamily: "monospace", color: "#444", lineHeight: 1.6 }}>
          <strong style={{ color: "#666" }}>Data Quality</strong> · Official track length: {s.official_length_m}m · Measured: {s.measured_length_m}m ({((s.measured_length_m - s.official_length_m) / s.official_length_m * 100).toFixed(1)}% dev)
          {" "} · Full throttle: {s.pct_full_throttle}% · Braking: {s.pct_braking}% · DRS active: {s.pct_drs_active}%
          {" "} · Source: FastF1 v3.8.1
        </div>
      </div>
    </div>
  );
}
