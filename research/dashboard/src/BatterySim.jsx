import { useState, useMemo } from "react";

const RHO = 1.225;
const G = 9.81;
const DT = 0.005;

// Fixed parameters
const FIXED = {
  mass: 780,
  icePower: 400,
  mgukPower: 350,
  crr: 0.010,
  driveEfficiency: 0.92,
};

// CdA values from CFD analysis (ScuderiaFans/Raceteq 2026 simulations)
// Straight mode: 0.72 m² — CFD reports ~0.715, rounded
// Corner mode:  0.91 m² — ~21% more drag than straight mode per CFD
const CDA = { straight: 0.72, corner: 0.91 };

const SCENARIOS = {
  bahrain_race: {
    label: "Bahrain Race",
    desc: "~1.75 MJ available entering the 1,090m main straight at ~150 km/h after T15. Battery depletes mid-straight — matches testing telemetry.",
    batteryMJ: 1.75, startSpeed: 150, taperStart: 290, taperEnd: 355,
  },
  bahrain_quali: {
    label: "Bahrain Qualifying",
    desc: "Teams bank energy on preceding lap. ~2.5 MJ available, aggressive entry. Still clips before T1.",
    batteryMJ: 2.5, startSpeed: 160, taperStart: 290, taperEnd: 355,
  },
  bahrain_overtake: {
    label: "Bahrain Overtake Mode",
    desc: "Chasing car within 1s — overtake mode raises full-power threshold to 337 km/h, plus 0.5 MJ extra recovery allowance.",
    batteryMJ: 2.25, startSpeed: 155, taperStart: 337, taperEnd: 355,
  },
  melbourne_race: {
    label: "Melbourne Race",
    desc: "Energy-poor circuit. Only 3–4 MJ recovery per lap spread across multiple straights. ~1 MJ per straight. Severe 55 km/h speed drops observed.",
    batteryMJ: 1.0, startSpeed: 140, taperStart: 290, taperEnd: 355,
  },
  theoretical: {
    label: "Theoretical Max",
    desc: "Full 4 MJ battery from 60 km/h. Pure physics ceiling — never occurs in racing.",
    batteryMJ: 4.0, startSpeed: 60, taperStart: 290, taperEnd: 355,
  },
};

function simulate(variable, aeroMode) {
  const cda = aeroMode === "corner" ? CDA.corner : CDA.straight;
  const p = { ...FIXED, ...variable, cda };
  const batteryJ = p.batteryMJ * 1e6;
  let v = p.startSpeed / 3.6, dist = 0, t = 0, used = 0, peak = v * 3.6;
  const snaps = [];
  const si = 0.02;

  while (used < batteryJ && t < 30) {
    const Fd = 0.5 * RHO * p.cda * v * v;
    const Fr = p.crr * p.mass * G;
    const R = Fd + Fr;
    const kmh = v * 3.6;
    let mgu = p.mgukPower * 1000;
    if (kmh > p.taperStart && kmh < p.taperEnd) {
      mgu = p.mgukPower * 1000 * Math.max(0, 1 - (kmh - p.taperStart) / (p.taperEnd - p.taperStart));
    } else if (kmh >= p.taperEnd) { mgu = 0; }

    const rem = batteryJ - used;
    if (mgu * DT > rem && mgu > 0) {
      const fdt = rem / mgu;
      const pw = (p.icePower * 1000 + mgu) * p.driveEfficiency;
      const a = (pw / Math.max(v, 1) - R) / p.mass;
      v += a * fdt; dist += v * fdt; t += fdt;
      if (v * 3.6 > peak) peak = v * 3.6;
      used = batteryJ; break;
    }
    const pw = (p.icePower * 1000 + mgu) * p.driveEfficiency;
    const a = (pw / Math.max(v, 1) - R) / p.mass;
    v += a * DT; if (v < 0) v = 0;
    dist += v * DT; used += mgu * DT; t += DT;
    if (v * 3.6 > peak) peak = v * 3.6;
    if (Math.floor(t / si) > snaps.length) {
      snaps.push({ t: +t.toFixed(3), v_kmh: +(v * 3.6).toFixed(1), dist_m: +dist.toFixed(1), dist_ft: Math.round(dist * 3.28084), battery_pct: +((1 - used / batteryJ) * 100).toFixed(1), power_kw: Math.round((p.icePower * 1000 + mgu) / 1000) });
    }
  }
  return { time: +t.toFixed(2), dist_m: Math.round(dist), dist_ft: Math.round(dist * 3.28084), speed_kmh: Math.round(v * 3.6), peak_kmh: Math.round(peak), snaps };
}

function Chart({ data, xKey, yKey, label, color, unit, w = 340, h = 88, vLine, altData }) {
  if (!data.length) return null;
  const all = altData ? [...data.map(d => d[yKey]), ...altData.map(d => d[yKey])] : data.map(d => d[yKey]);
  const allX = altData ? [...data.map(d => d[xKey]), ...altData.map(d => d[xKey])] : data.map(d => d[xKey]);
  const xMn = Math.min(...allX), xMx = Math.max(...allX), yMn = Math.min(...all), yMx = Math.max(...all);
  const m = { l: 2, r: 2, t: 4, b: 4 }, cw = w - m.l - m.r, ch = h - m.t - m.b;
  const sx = v => m.l + (xMx === xMn ? cw / 2 : ((v - xMn) / (xMx - xMn)) * cw);
  const sy = v => m.t + ch - (yMx === yMn ? ch / 2 : ((v - yMn) / (yMx - yMn)) * ch);

  const mkPath = (d) => d.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[xKey]).toFixed(1)},${sy(p[yKey]).toFixed(1)}`).join(" ");
  const mkArea = (d) => {
    const xs = d.map(p => p[xKey]);
    return mkPath(d) + ` L${sx(xs[xs.length - 1]).toFixed(1)},${(m.t + ch).toFixed(1)} L${sx(xs[0]).toFixed(1)},${(m.t + ch).toFixed(1)} Z`;
  };

  const gid = `g-${yKey}-${color.replace('#', '')}`;
  const ys = data.map(d => d[yKey]);
  return (
    <div style={{ marginBottom: 4 }}>
      <div style={{ fontSize: 9, color: "#555", letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 1, fontFamily: "monospace" }}>{label}</div>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.18" /><stop offset="100%" stopColor={color} stopOpacity="0.01" /></linearGradient>
          <linearGradient id={gid + "alt"} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#888" stopOpacity="0.08" /><stop offset="100%" stopColor="#888" stopOpacity="0.01" /></linearGradient>
        </defs>
        {altData && altData.length > 0 && (<><path d={mkArea(altData)} fill={`url(#${gid}alt)`} /><path d={mkPath(altData)} fill="none" stroke="#555" strokeWidth="1" strokeDasharray="3,2" /></>)}
        <path d={mkArea(data)} fill={`url(#${gid})`} />
        <path d={mkPath(data)} fill="none" stroke={color} strokeWidth="1.5" />
        {vLine != null && xKey === "dist_m" && xMn <= vLine && vLine <= xMx && (
          <><line x1={sx(vLine)} y1={m.t} x2={sx(vLine)} y2={m.t + ch} stroke="#ff4444" strokeWidth="0.7" strokeDasharray="3,3" /><text x={sx(vLine) + 3} y={m.t + 10} fontSize="7" fill="#ff4444" fontFamily="monospace">T1</text></>
        )}
        <text x={w - 4} y={14} textAnchor="end" fontSize="10" fill={color} fontFamily="monospace" fontWeight="600">{ys[ys.length - 1].toFixed(yKey === "battery_pct" ? 1 : 0)}{unit}</text>
      </svg>
    </div>
  );
}

function Slider({ label, value, onChange, min, max, step, unit }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
        <span style={{ fontSize: 10, color: "#777", textTransform: "uppercase", letterSpacing: "0.04em", fontFamily: "monospace" }}>{label}</span>
        <span style={{ fontSize: 11, color: "#ddd", fontFamily: "monospace", fontWeight: 600 }}>{typeof value === 'number' && value % 1 !== 0 ? value.toFixed(2) : value}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ width: "100%", accentColor: "#ff1801", height: 2, cursor: "pointer" }} />
    </div>
  );
}

function Stat({ value, label, accent }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontFamily: "monospace", fontSize: 22, fontWeight: 700, color: accent || "#fff", lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontFamily: "monospace", fontSize: 8, color: "#555", textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 2 }}>{label}</div>
    </div>
  );
}

export default function App() {
  const [sKey, setSKey] = useState("bahrain_race");
  const [custom, setCustom] = useState(SCENARIOS.bahrain_race);
  const [isCustom, setIsCustom] = useState(false);
  const [aeroMode, setAeroMode] = useState("straight");

  const vars = isCustom ? custom : SCENARIOS[sKey];
  const result = useMemo(() => simulate(vars, aeroMode), [vars, aeroMode]);
  const altMode = aeroMode === "straight" ? "corner" : "straight";
  const altResult = useMemo(() => simulate(vars, altMode), [vars, altMode]);
  const BAHRAIN = 1090;

  const pick = k => { setSKey(k); setCustom(SCENARIOS[k]); setIsCustom(false); };
  const tweak = (k, v) => { setCustom(p => ({ ...p, [k]: v })); setIsCustom(true); };
  const sc = isCustom ? { label: "Custom", desc: "Your modified parameters" } : SCENARIOS[sKey];
  const activeCda = aeroMode === "corner" ? CDA.corner : CDA.straight;
  const delta_m = result.dist_m - altResult.dist_m;

  return (
    <div style={{ minHeight: "100vh", background: "#080808", color: "#d0d0d0", fontFamily: "'Segoe UI',system-ui,sans-serif", padding: "20px 12px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <div style={{ width: 3, height: 20, background: "#ff1801", borderRadius: 1 }} />
            <h1 style={{ fontFamily: "monospace", fontSize: 15, fontWeight: 700, color: "#fff", margin: 0 }}>F1 2026 · BATTERY DEPLETION ON A STRAIGHT</h1>
          </div>
          <p style={{ fontSize: 11, color: "#555", margin: "4px 0 0 11px", lineHeight: 1.5 }}>
            How far does the car travel while deploying MGU-K energy? Toggle aero mode to see the drag impact.
          </p>
        </div>

        {/* Fixed params + aero toggle row */}
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14, padding: "8px 12px", background: "#0d0d0d", borderRadius: 4, border: "1px solid #181818" }}>
          {[["Mass", "780 kg"], ["ICE", "400 kW"], ["MGU-K", "350 kW"], ["η", "92%"]].map(([l, v]) => (
            <div key={l} style={{ fontFamily: "monospace", fontSize: 9, color: "#555" }}>
              <span style={{ color: "#888" }}>{l}</span> <span style={{ color: "#aaa", fontWeight: 600 }}>{v}</span>
            </div>
          ))}

          {/* Aero mode toggle */}
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 0, border: "1px solid #333", borderRadius: 4, overflow: "hidden" }}>
            <button onClick={() => setAeroMode("straight")} style={{
              background: aeroMode === "straight" ? "#1a3a1a" : "transparent",
              color: aeroMode === "straight" ? "#44ff44" : "#555",
              border: "none", fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
              cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em",
              borderRight: "1px solid #333",
            }}>
              Straight · {CDA.straight} m²
            </button>
            <button onClick={() => setAeroMode("corner")} style={{
              background: aeroMode === "corner" ? "#3a2a1a" : "transparent",
              color: aeroMode === "corner" ? "#ffaa00" : "#555",
              border: "none", fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
              cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em",
            }}>
              Corner · {CDA.corner} m²
            </button>
          </div>
        </div>

        {/* Aero mode info */}
        <div style={{
          padding: "6px 12px", marginBottom: 14, borderRadius: 4, fontSize: 10, fontFamily: "monospace", lineHeight: 1.6,
          background: aeroMode === "straight" ? "#0a1a0a" : "#1a150a",
          border: `1px solid ${aeroMode === "straight" ? "#1a3a1a" : "#3a2a1a"}`,
          color: aeroMode === "straight" ? "#6aaa6a" : "#aa8844",
        }}>
          <strong style={{ color: aeroMode === "straight" ? "#44ff44" : "#ffaa00" }}>
            {aeroMode === "straight" ? "Straight Mode" : "Corner Mode"}
          </strong>
          {aeroMode === "straight"
            ? " — Front and rear wing flaps open to low-drag config. CdA 0.72 m² based on CFD simulation (~21% less drag than corner mode). Used on all designated straights by all cars."
            : " — Wings in high-downforce position. CdA 0.91 m² (CFD baseline). More drag means battery depletes over a shorter distance, but the car is rarely deploying full MGU-K power in corners during racing."
          }
          {" "}
          <span style={{ color: "#888" }}>
            Δ vs {altMode} mode: {delta_m > 0 ? "+" : ""}{delta_m}m ({delta_m > 0 ? "+" : ""}{Math.round(delta_m * 3.28084)} ft)
          </span>
        </div>

        {/* Scenario buttons */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {Object.entries(SCENARIOS).map(([k, s]) => (
            <button key={k} onClick={() => pick(k)} style={{
              background: sKey === k && !isCustom ? "#ff1801" : "#161616",
              color: sKey === k && !isCustom ? "#fff" : "#888",
              border: "1px solid " + (sKey === k && !isCustom ? "#ff1801" : "#222"),
              fontFamily: "monospace", fontSize: 9, padding: "5px 10px",
              borderRadius: 3, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.04em",
            }}>
              {s.label}
            </button>
          ))}
          {isCustom && <span style={{ fontFamily: "monospace", fontSize: 9, color: "#ff1801", alignSelf: "center", marginLeft: 4 }}>● CUSTOM</span>}
        </div>

        {/* Scenario description */}
        <div style={{ background: "#0f0f0f", border: "1px solid #1a1a1a", borderRadius: 6, padding: 12, marginBottom: 14, fontSize: 11, color: "#777", lineHeight: 1.6 }}>
          <span style={{ color: "#ccc", fontWeight: 600 }}>{sc.label}:</span> {sc.desc}
        </div>

        {/* Results */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 8, padding: 14, background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", marginBottom: 14 }}>
          <Stat value={result.dist_ft.toLocaleString()} label="feet" accent="#00d4ff" />
          <Stat value={result.dist_m.toLocaleString()} label="meters" />
          <Stat value={result.time + "s"} label="depletion time" />
          <Stat value={result.peak_kmh} label="peak km/h" accent="#ff1801" />
          <Stat value={result.speed_kmh} label="km/h at empty" accent="#ffaa00" />
        </div>

        {/* Bahrain bar */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14, marginBottom: 14 }}>
          <div style={{ fontFamily: "monospace", fontSize: 9, color: "#ff1801", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
            Distance vs Bahrain main straight (1,090m)
          </div>
          <div style={{ position: "relative", height: 28, background: "#1a1a1a", borderRadius: 3, overflow: "hidden" }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${Math.min(100, (BAHRAIN / Math.max(result.dist_m, BAHRAIN)) * 100)}%`, background: "rgba(255,255,255,0.04)", borderRight: "2px dashed #ff4444" }} />
            {/* Alt mode ghost bar */}
            <div style={{ position: "absolute", left: 0, top: 6, height: 16, borderRadius: 2, width: `${Math.min(100, (altResult.dist_m / Math.max(result.dist_m, altResult.dist_m, BAHRAIN)) * 100)}%`, background: "rgba(255,255,255,0.06)", border: "1px dashed #444", transition: "width 0.3s" }} />
            {/* Primary bar */}
            <div style={{ position: "absolute", left: 0, top: 4, height: 20, borderRadius: 2, width: `${Math.min(100, (result.dist_m / Math.max(result.dist_m, altResult.dist_m, BAHRAIN)) * 100)}%`, background: aeroMode === "straight" ? "linear-gradient(90deg,#44ff4422,#44ff4466)" : "linear-gradient(90deg,#ffaa0022,#ffaa0066)", transition: "width 0.3s" }} />
            <div style={{ position: "absolute", right: 8, top: 7, fontFamily: "monospace", fontSize: 9, color: "#aaa" }}>
              {result.dist_m > BAHRAIN ? `+${result.dist_m - BAHRAIN}m beyond straight` : `depletes ${BAHRAIN - result.dist_m}m before T1`}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontFamily: "monospace", fontSize: 8, color: "#555" }}>
            <span>T15 exit</span>
            <span style={{ color: "#ff4444" }}>T1 braking ({BAHRAIN}m)</span>
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 8, color: "#444", marginTop: 4 }}>
            Dashed outline = {altMode} mode comparison ({altResult.dist_m}m)
          </div>
        </div>

        {/* Charts with ghost overlay */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, padding: 14, background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", marginBottom: 14 }}>
          <Chart data={result.snaps} xKey="dist_m" yKey="v_kmh" label="Speed vs Distance" color={aeroMode === "straight" ? "#44ff44" : "#ffaa00"} unit=" km/h" vLine={BAHRAIN} altData={altResult.snaps} />
          <Chart data={result.snaps} xKey="dist_m" yKey="battery_pct" label="Battery vs Distance" color="#00d4ff" unit="%" vLine={BAHRAIN} altData={altResult.snaps} />
          <Chart data={result.snaps} xKey="t" yKey="v_kmh" label="Speed vs Time" color={aeroMode === "straight" ? "#44ff44" : "#ffaa00"} unit=" km/h" altData={altResult.snaps} />
          <Chart data={result.snaps} xKey="t" yKey="power_kw" label="Total Power vs Time" color="#ff1801" unit=" kW" altData={altResult.snaps} />
        </div>

        {/* Sliders */}
        <div style={{ background: "#111", borderRadius: 6, border: "1px solid #1a1a1a", padding: 14 }}>
          <div style={{ fontFamily: "monospace", fontSize: 9, color: "#ff1801", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 12 }}>
            Variable Parameters
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 20px" }}>
            <Slider label="Entry Speed" value={custom.startSpeed} onChange={v => tweak("startSpeed", v)} min={40} max={220} step={5} unit=" km/h" />
            <Slider label="Battery Available" value={custom.batteryMJ} onChange={v => tweak("batteryMJ", v)} min={0.5} max={4} step={0.25} unit=" MJ" />
            <Slider label="Taper Start" value={custom.taperStart} onChange={v => tweak("taperStart", v)} min={260} max={340} step={5} unit=" km/h" />
            <Slider label="Taper End" value={custom.taperEnd} onChange={v => tweak("taperEnd", v)} min={340} max={380} step={5} unit=" km/h" />
          </div>
        </div>
      </div>
    </div>
  );
}
