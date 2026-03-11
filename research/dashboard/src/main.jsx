import { createRoot } from "react-dom/client";
import { useState } from "react";
import TelemetryExplorer from "./TelemetryExplorer";
import EnergyExplorer from "./EnergyExplorer";
import BatterySim from "./BatterySim";

const TABS = [
  { id: "telemetry", label: "Telemetry Explorer" },
  { id: "energy", label: "Energy Model" },
  { id: "battery", label: "Battery Sim (2026)" },
];

function App() {
  const [tab, setTab] = useState("telemetry");

  return (
    <div style={{ minHeight: "100vh", background: "#080808" }}>
      {/* Tab bar */}
      <div style={{
        display: "flex", gap: 0, borderBottom: "1px solid #222",
        background: "#0a0a0a", position: "sticky", top: 0, zIndex: 10,
      }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "10px 16px", borderRight: "1px solid #222",
        }}>
          <div style={{ width: 3, height: 16, background: "#ff1801", borderRadius: 1 }} />
          <span style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: "#555" }}>
            PU DEPLOYMENT STUDY
          </span>
        </div>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            background: tab === t.id ? "#161616" : "transparent",
            color: tab === t.id ? "#fff" : "#555",
            border: "none", borderBottom: tab === t.id ? "2px solid #ff1801" : "2px solid transparent",
            fontFamily: "monospace", fontSize: 10, padding: "10px 20px",
            cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.05em",
          }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "telemetry" && <TelemetryExplorer />}
      {tab === "energy" && <EnergyExplorer />}
      {tab === "battery" && <BatterySim />}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
