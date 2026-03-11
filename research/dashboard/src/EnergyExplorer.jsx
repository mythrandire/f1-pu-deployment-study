import { useState, useMemo } from "react";
import ENERGY_DATA from "../../energy_dashboard_data.json";

const PHASE_COLORS = {
  dep: "#00ff88",   // deploy (full + partial)
  har: "#ff4444",   // harvest (brake + coast)
  neu: "#555555",   // neutral
};

const PHASE_LABELS = {
  dep: "Deploy",
  har: "Harvest",
  neu: "Neutral",
};

function EnergyTrackMap({ telemetry, w = 320, h = 280, colorBy }) {
  if (!telemetry || !telemetry.length) return null;
  const xs = telemetry.map(p => p.x), ys = telemetry.map(p => p.y);
  const xMn = Math.min(...xs), xMx = Math.max(...xs), yMn = Math.min(...ys), yMx = Math.max(...ys);
  const xRange = xMx - xMn || 1, yRange = yMx - yMn || 1;
  const scale = Math.min((w - 40) / xRange, (h - 40) / yRange);
  const ox = (w - xRange * scale) / 2, oy = (h - yRange * scale) / 2;
  const tx = v => ox + (v - xMn) * scale;
  const ty = v => h - (oy + (v - yMn) * scale);

  const getColor = (p) => {
    if (colorBy === "phase") return PHASE_COLORS[p.ph] || "#555";
    if (colorBy === "mguk") {
      const v = p.mk; // kW, -120 to +120
      if (v > 10) {
        const ratio = Math.min(1, v / 120);
        return `rgb(${Math.round(50 * (1 - ratio))},${Math.round(100 + 155 * ratio)},${Math.round(50 + 86 * ratio)})`;
      }
      if (v < -10) {
        const ratio = Math.min(1, -v / 120);
        return `rgb(${Math.round(100 + 155 * ratio)},${Math.round(50 * (1 - ratio))},${Math.round(50 * (1 - ratio))})`;
      }
      return "#555";
    }
    if (colorBy === "speed") {
      const sMin = 50, sMax = 340;
      const ratio = Math.max(0, Math.min(1, (p.s - sMin) / (sMax - sMin)));
      const r = Math.round(255 * ratio), b = Math.round(255 * (1 - ratio));
      return `rgb(${r},40,${b})`;
    }
    if (colorBy === "soc") {
      const socVal = p.socM ?? p.soc;
      const socMin = 0, socMax = 4000; // absolute scale: 0 to 4000 kJ
      const ratio = Math.max(0, Math.min(1, (socVal - socMin) / (socMax - socMin)));
      return `rgb(${Math.round(255 * (1 - ratio))},${Math.round(180 * ratio + 40)},${Math.round(255 * ratio)})`;
    }
    if (colorBy === "braking") {
      return p.b ? "#ff4444" : (p.t > 90 ? "#00ff88" : "#333");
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
            stroke={getColor(p)} strokeWidth="3" strokeLinecap="round" />
        );
      })}
      <circle cx={tx(telemetry[0].x)} cy={ty(telemetry[0].y)} r="4" fill="#ff1801" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}

function TracePlot({ data, xKey, yKey, w = 420, h = 80, label, unit, color, yMin: yMinP, yMax: yMaxP, zeroLine, phaseShading }) {
  if (!data || !data.length) return null;
  const xs = data.map(d => d[xKey]), ys = data.map(d => d[yKey]);
  const xMn = Math.min(...xs), xMx = Math.max(...xs);
  const yMn = yMinP ?? Math.min(...ys), yMx = yMaxP ?? Math.max(...ys);
  const m = { l: 48, r: 8, t: 14, b: 4 }, cw = w - m.l - m.r, ch = h - m.t - m.b;
  const sx = v => m.l + (xMx === xMn ? cw / 2 : ((v - xMn) / (xMx - xMn)) * cw);
  const sy = v => m.t + ch - (yMx === yMn ? ch / 2 : ((v - yMn) / (yMx - yMn)) * ch);

  const yTicks = 3;
  const yStep = (yMx - yMn) / yTicks;

  // Build path with per-segment coloring if phaseShading
  let segments = [];
  if (phaseShading) {
    let curColor = PHASE_COLORS[data[0].ph] || "#555";
    let curPath = `M${sx(data[0][xKey]).toFixed(1)},${sy(data[0][yKey]).toFixed(1)}`;
    for (let i = 1; i < data.length; i++) {
      const c = PHASE_COLORS[data[i].ph] || "#555";
      const pt = `L${sx(data[i][xKey]).toFixed(1)},${sy(data[i][yKey]).toFixed(1)}`;
      if (c !== curColor) {
        curPath += pt;
        segments.push({ path: curPath, color: curColor });
        curPath = `M${sx(data[i][xKey]).toFixed(1)},${sy(data[i][yKey]).toFixed(1)}`;
        curColor = c;
      } else {
        curPath += pt;
      }
    }
    segments.push({ path: curPath, color: curColor });
  } else {
    const path = data.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[xKey]).toFixed(1)},${sy(p[yKey]).toFixed(1)}`).join(" ");
    segments = [{ path, color: color || "#888" }];
  }

  return (
    <div style={{ marginBottom: 4 }}>
      {label && <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 1, fontFamily: "monospace" }}>{label}</div>}
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = yMn + i * yStep;
          return (
            <g key={i}>
              <line x1={m.l} y1={sy(val)} x2={m.l + cw} y2={sy(val)} stroke="#1a1a1a" strokeWidth="0.5" />
              <text x={m.l - 4} y={sy(val) + 3} textAnchor="end" fontSize="7" fill="#444" fontFamily="monospace">
                {Math.abs(val) >= 1000 ? (val/1000).toFixed(0) + "k" : val % 1 === 0 ? val : val.toFixed(1)}
              </text>
            </g>
          );
        })}
        {zeroLine && yMn < 0 && yMx > 0 && (
          <line x1={m.l} y1={sy(0)} x2={m.l + cw} y2={sy(0)} stroke="#444" strokeWidth="0.5" strokeDasharray="3,3" />
        )}
        {segments.map((seg, i) => (
          <path key={i} d={seg.path} fill="none" stroke={seg.color} strokeWidth="1.5" />
        ))}
        <text x={w - 4} y={12} textAnchor="end" fontSize="9" fill={color || "#aaa"} fontFamily="monospace" fontWeight="600">
          {ys[ys.length - 1].toFixed(yKey === "a" ? 1 : 0)}{unit || ""}
        </text>
      </svg>
    </div>
  );
}

function Stat({ value, label, accent }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontFamily: "monospace", fontSize: 18, fontWeight: 700, color: accent || "#fff", lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontFamily: "monospace", fontSize: 7, color: "#555", textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function EnergyBar({ deployed, brakeHarvest, coastHarvest, mguhImplied, w = 680 }) {
  const total = deployed;
  const bh = brakeHarvest / total * 100;
  const ch = coastHarvest / total * 100;
  const mh = mguhImplied / total * 100;
  return (
    <div>
      <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 4, fontFamily: "monospace" }}>
        Energy Balance — Where does the 4 MJ come from?
      </div>
      <div style={{ display: "flex", height: 24, borderRadius: 3, overflow: "hidden", background: "#1a1a1a" }}>
        <div style={{ width: `${bh}%`, background: "#ff4444", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 8, fontFamily: "monospace", color: "#fff" }}>{brakeHarvest.toFixed(2)} MJ</span>
        </div>
        <div style={{ width: `${ch}%`, background: "#ff8844", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 8, fontFamily: "monospace", color: "#fff" }}>{coastHarvest.toFixed(2)} MJ</span>
        </div>
        <div style={{ width: `${mh}%`, background: "#8866ff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 8, fontFamily: "monospace", color: "#fff" }}>{mguhImplied.toFixed(2)} MJ</span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 16, marginTop: 4 }}>
        {[
          { color: "#ff4444", label: "Brake Harvest (MGU-K)" },
          { color: "#ff8844", label: "Coast Harvest (MGU-K)" },
          { color: "#8866ff", label: "MGU-H Implied" },
        ].map(l => (
          <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: l.color }} />
            <span style={{ fontSize: 8, fontFamily: "monospace", color: "#888" }}>{l.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LapEnergyChart({ lapEnergy, driver, w = 680, h = 160 }) {
  const laps = lapEnergy[driver] || [];
  if (!laps.length) return null;
  const ns = laps.map(l => l.n), nMn = Math.min(...ns), nMx = Math.max(...ns);
  const m = { l: 48, r: 8, t: 14, b: 20 }, cw = w - m.l - m.r, ch = h - m.t - m.b;
  const yMx = 4.5, yMn = 0;
  const sx = n => m.l + ((n - nMn) / (nMx - nMn)) * cw;
  const sy = v => m.t + ch - ((v - yMn) / (yMx - yMn)) * ch;
  const barW = Math.max(2, cw / laps.length - 1);

  return (
    <div>
      <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 4, fontFamily: "monospace" }}>
        Lap-by-Lap Energy — {driver}
      </div>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
        {[0, 1, 2, 3, 4].map(v => (
          <g key={v}>
            <line x1={m.l} y1={sy(v)} x2={m.l + cw} y2={sy(v)} stroke="#1a1a1a" strokeWidth="0.5" />
            <text x={m.l - 4} y={sy(v) + 3} textAnchor="end" fontSize="7" fill="#444" fontFamily="monospace">{v} MJ</text>
          </g>
        ))}
        {laps.map((l, i) => {
          const x = sx(l.n) - barW / 2;
          const bhH = (l.bh / yMx) * ch;
          const chH = (l.ch / yMx) * ch;
          const mhH = (l.mgh / yMx) * ch;
          let yOff = m.t + ch;
          return (
            <g key={i}>
              <rect x={x} y={yOff - bhH} width={barW} height={bhH} fill="#ff4444" opacity={0.8} />
              <rect x={x} y={yOff - bhH - chH} width={barW} height={chH} fill="#ff8844" opacity={0.8} />
              <rect x={x} y={yOff - bhH - chH - mhH} width={barW} height={mhH} fill="#8866ff" opacity={0.8} />
            </g>
          );
        })}
        {/* 4 MJ cap line */}
        <line x1={m.l} y1={sy(4)} x2={m.l + cw} y2={sy(4)} stroke="#ff1801" strokeWidth="0.7" strokeDasharray="4,3" />
        <text x={m.l + cw + 2} y={sy(4) + 3} fontSize="7" fill="#ff1801" fontFamily="monospace">4 MJ cap</text>
        {/* X-axis */}
        {[nMn, Math.round((nMn + nMx) / 2), nMx].map(n => (
          <text key={n} x={sx(n)} y={h - 4} textAnchor="middle" fontSize="7" fill="#444" fontFamily="monospace">L{n}</text>
        ))}
      </svg>
    </div>
  );
}

export default function EnergyExplorer() {
  const [selectedDriver, setSelectedDriver] = useState(ENERGY_DATA.drivers[0]);
  const [mapColor, setMapColor] = useState("mguk");

  const s = ENERGY_DATA.summary;
  const driverData = ENERGY_DATA.driver_laps[selectedDriver];
  const tel = driverData.telemetry;
  const ls = driverData.lap_summary;

  return (
    <div style={{ minHeight: "100vh", background: "#080808", color: "#d0d0d0", fontFamily: "'Segoe UI',system-ui,sans-serif", padding: "20px 12px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <div style={{ width: 3, height: 20, background: "#00ff88", borderRadius: 1 }} />
            <h1 style={{ fontFamily: "monospace", fontSize: 15, fontWeight: 700, color: "#fff", margin: 0 }}>
              ENERGY DEPLOYMENT · {s.circuit.toUpperCase()} {s.year}
            </h1>
          </div>
          <p style={{ fontSize: 11, color: "#555", margin: "4px 0 0 11px", lineHeight: 1.5 }}>
            Reference model energy reconstruction (2022-2025 PU: ICE 550kW + MGU-K 120kW). {s.num_laps} laps, {s.num_drivers} drivers.
          </p>
        </div>

        {/* Summary stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 8, padding: 14, background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", marginBottom: 14 }}>
          <Stat value={s.median_deploy_mj + ""} label="Deploy (MJ)" accent="#00ff88" />
          <Stat value={s.median_harvest_mj + ""} label="MGU-K Harvest" accent="#ff4444" />
          <Stat value={s.median_mguh_mj + ""} label="MGU-H Implied" accent="#8866ff" />
          <Stat value={s.cap_hit_rate + "%"} label="Cap Hit Rate" accent="#ff1801" />
          <Stat value={s.median_brake_harvest_mj + ""} label="Brake Harvest" accent="#ff4444" />
          <Stat value={s.median_coast_harvest_mj + ""} label="Coast Harvest" accent="#ff8844" />
        </div>

        {/* Driver selector */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {ENERGY_DATA.drivers.map(d => (
            <button key={d} onClick={() => setSelectedDriver(d)} style={{
              background: selectedDriver === d ? "#00ff88" : "#161616",
              color: selectedDriver === d ? "#000" : "#888",
              border: "1px solid " + (selectedDriver === d ? "#00ff88" : "#222"),
              fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
              borderRadius: 3, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em", fontWeight: selectedDriver === d ? 700 : 400,
            }}>
              {d}
            </button>
          ))}
        </div>

        {/* Driver lap info */}
        <div style={{ background: "#0f0f0f", border: "1px solid #1a1a1a", borderRadius: 6, padding: 12, marginBottom: 14, fontSize: 11, color: "#777", lineHeight: 1.6 }}>
          <span style={{ color: "#ccc", fontWeight: 600 }}>{selectedDriver}</span> — Lap {driverData.lap_number} (median energy lap)
          {" · "}Deploy: <span style={{ color: "#00ff88" }}>{ls.total_deploy_mj} MJ</span>
          {" · "}Harvest: <span style={{ color: "#ff4444" }}>{ls.total_harvest_mj} MJ</span>
          {" · "}MGU-H: <span style={{ color: "#8866ff" }}>{ls.mguh_implied_mj} MJ</span>
          {ls.cap_hit && <span> · Cap hit at <span style={{ color: "#ff1801" }}>{ls.cap_hit_dist_m}m</span></span>}
        </div>

        {/* Track map + telemetry */}
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 12, marginBottom: 14 }}>
          {/* Track map */}
          <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 12 }}>
            <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 6, fontFamily: "monospace" }}>
              Track Map
            </div>
            <div style={{ display: "flex", gap: 0, border: "1px solid #333", borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
              {["mguk", "phase", "speed", "soc", "braking"].map(mode => (
                <button key={mode} onClick={() => setMapColor(mode)} style={{
                  flex: 1,
                  background: mapColor === mode ? "#222" : "transparent",
                  color: mapColor === mode ? "#fff" : "#555",
                  border: "none", fontFamily: "monospace", fontSize: 7, padding: "4px 1px",
                  cursor: "pointer", textTransform: "uppercase",
                  borderRight: mode !== "braking" ? "1px solid #333" : "none",
                }}>
                  {mode}
                </button>
              ))}
            </div>
            <EnergyTrackMap telemetry={tel} w={296} h={250} colorBy={mapColor} />
            <div style={{ fontFamily: "monospace", fontSize: 8, color: "#444", marginTop: 4, textAlign: "center" }}>
              {mapColor === "mguk" && "Green = deploy · Red = harvest · Grey = neutral"}
              {mapColor === "phase" && "Green = deploy · Red = harvest · Grey = neutral"}
              {mapColor === "speed" && "Blue = slow · Red = fast"}
              {mapColor === "soc" && "Red = depleted · Blue = charged"}
              {mapColor === "braking" && "Red = braking · Green = full throttle · Dark = coasting"}
            </div>
          </div>

          {/* Telemetry traces */}
          <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 12 }}>
            <TracePlot data={tel} xKey="d" yKey="s" label="Speed (km/h)" unit=" km/h" color="#00d4ff" w={410} h={70} yMin={0} />
            <TracePlot data={tel} xKey="d" yKey="mk" label="MGU-K Power (kW)" unit=" kW" w={410} h={70} yMin={-130} yMax={130} zeroLine phaseShading />
            <TracePlot data={tel.map(p => ({ ...p, socPlot: p.socM ?? p.soc }))} xKey="d" yKey="socPlot" label={tel[0]?.socM != null ? "State of Charge — Absolute (kJ)" : "State of Charge (kJ)"} unit=" kJ" color="#8866ff" w={410} h={60} yMin={tel[0]?.socM != null ? 0 : undefined} yMax={tel[0]?.socM != null ? 4000 : undefined} zeroLine={tel[0]?.socM == null} />
            <TracePlot data={tel} xKey="d" yKey="cd" label="Cumulative Deploy (kJ)" unit=" kJ" color="#ff1801" w={410} h={60} yMin={0} />
          </div>
        </div>

        {/* Energy balance bar */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14, marginBottom: 14 }}>
          <EnergyBar
            deployed={ls.total_deploy_mj}
            brakeHarvest={ls.brake_harvest_mj}
            coastHarvest={ls.coast_harvest_mj}
            mguhImplied={ls.mguh_implied_mj}
          />
        </div>

        {/* Lap-by-lap energy chart */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14, marginBottom: 14 }}>
          <LapEnergyChart lapEnergy={ENERGY_DATA.lap_energy} driver={selectedDriver} />
        </div>

        {/* Model info footer */}
        <div style={{ padding: "10px 12px", background: "#0a0a0a", borderRadius: 4, border: "1px solid #151515", fontSize: 9, fontFamily: "monospace", color: "#444", lineHeight: 1.6 }}>
          <strong style={{ color: "#666" }}>Reference Model</strong> · ICE 550kW + MGU-K 120kW · Mass 850kg · CdA 1.10/0.95 m²
          {" "} · eta_drive 0.92 · eta_es 0.85 · 4 MJ deploy cap/lap · MGU-H contribution inferred as residual
        </div>
      </div>
    </div>
  );
}
