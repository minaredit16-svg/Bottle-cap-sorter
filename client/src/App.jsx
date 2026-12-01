import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, LineChart, Line, Legend,
} from "recharts";

const COLOR_HEX = { White: "#e5e7eb", Orange: "#fb923c", Blue: "#3b82f6", Green: "#22c55e" };
const COLORS = Object.keys(COLOR_HEX);
const SERVO = [
  ["White", 50], ["Orange", 72], ["Center", 90], ["Blue", 108], ["Green", 130],
];
const CONF_THRESHOLD = 80;

const post = (url, body) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });

function Card({ title, children, className = "" }) {
  return (
    <div className={`rounded-lg border border-edge bg-panel p-4 shadow-lg ${className}`}>
      {title && <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">{title}</h2>}
      {children}
    </div>
  );
}

function Kpi({ label, value, unit, badge, sub }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">{label}</span>
        {badge}
      </div>
      <div className="mt-2 font-mono text-3xl font-bold text-white sm:text-4xl">
        {value}
        <span className="ml-1 text-base font-normal text-slate-400">{unit}</span>
      </div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  );
}

function Pill({ ok, children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
      ok ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>
      <span className={`h-2 w-2 rounded-full ${ok ? "animate-pulse bg-emerald-400" : "bg-red-400"}`} />
      {children}
    </span>
  );
}

const fmtTime = (t) => (t ? new Date(t).toLocaleTimeString() : "--");

function exportCsv(history) {
  const rows = [["Timestamp", "Color", "Servo Angle (deg)", "Confidence (%)", "Response Time (ms)", "Total Sorted"]];
  history.forEach((e) => rows.push([e.timestamp, e.color, e.servo_angle, e.confidence_pct, e.response_time_ms, e.total_sorted]));
  const csv = rows.map((r) => r.join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `cap-sorter-log-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/telemetry");
      setData(await r.json());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 1000);
    return () => clearInterval(id);
  }, [load]);

  const s = data?.state;
  const history = data?.history || [];
  const running = data?.control?.conveyor_running ?? true;
  const online = !!data?.online && !error;

  const toggleBelt = async () => {
    setData((d) => d && { ...d, control: { ...d.control, conveyor_running: !running } });
    await post("/api/control", { conveyor_running: !running });
    load();
  };
  const reset = async () => {
    if (!confirm("Reset all counters and clear the event log?")) return;
    await post("/api/control", { reset_counts: true });
    load();
  };
  const simulate = async () => { await post("/api/simulate"); load(); };

  const counts = s?.counts || { White: 0, Orange: 0, Blue: 0, Green: 0 };
  const countData = COLORS.map((c) => ({ name: c, value: counts[c] || 0 }));
  const last30 = useMemo(
    () => history.slice(-30).map((e, i) => ({ n: e.total_sorted ?? i, rt: e.response_time_ms, conf: e.confidence_pct })),
    [history]
  );
  const confOk = s && s.confidence_pct >= CONF_THRESHOLD;
  const rtOk = s && s.response_time_ms < 100;
  const tableRows = [...history].reverse();
  const activeColor = s?.color;
  const tooltipStyle = { background: "#0d0f12", border: "1px solid #262c35", borderRadius: 6 };

  return (
    <div className="mx-auto max-w-7xl p-3 sm:p-6">
      {/* Header */}
      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            <span className="text-amber-400">▣</span> AI Bottle Cap Sorting Conveyor
          </h1>
          <p className="text-xs text-slate-500">Raspberry Pi 5 • Industrial IoT Cloud Dashboard</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill ok={online}>{online ? "PI ONLINE" : "PI OFFLINE"}</Pill>
          <button onClick={simulate}
            className="rounded border border-amber-500/50 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20">
            ⚙ Simulate Cap
          </button>
        </div>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total Caps Sorted" value={s?.total_sorted ?? 0} unit="caps" />
        <Kpi label="AI Response Time" value={s ? s.response_time_ms.toFixed(1) : "--"} unit="ms"
          badge={<Pill ok={online && rtOk}>{online ? (rtOk ? "LIVE" : "SLOW") : "NO SIGNAL"}</Pill>}
          sub="Target: < 100 ms" />
        <Kpi label="AI Model Confidence" value={s ? s.confidence_pct.toFixed(1) : "--"} unit="%"
          badge={s && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              confOk ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>
              {confOk ? `✓ ≥ ${CONF_THRESHOLD}%` : `< ${CONF_THRESHOLD}%`}
            </span>
          )}
          sub={`Threshold: ${CONF_THRESHOLD}%`} />
        <Kpi label="Production Throughput" value={s ? s.throughput_cpm.toFixed(1) : "--"} unit="caps/min" />
      </div>

      {/* Hardware + counts */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card title="Live Hardware State  (Input → Output)" className="lg:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded border border-edge bg-base p-3">
              <div className="text-[11px] uppercase text-slate-500">Input • Detected Color</div>
              <div className="mt-2 flex items-center gap-2 font-mono text-xl font-bold">
                <span className="h-5 w-5 rounded-full border border-slate-600"
                  style={{ background: COLOR_HEX[activeColor] || "#475569" }} />
                {activeColor || "--"}
              </div>
              <div className="mt-1 truncate font-mono text-xs text-slate-500">{s?.current_state || "waiting…"}</div>
            </div>
            <div className="rounded border border-edge bg-base p-3">
              <div className="text-[11px] uppercase text-slate-500">Output • MG995 Servo Chute</div>
              <div className="mt-2 font-mono text-xl font-bold text-amber-400">{s ? `${s.servo_angle}°` : "--"}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {SERVO.map(([n, a]) => (
                  <span key={n} className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    s?.servo_angle === a ? "bg-amber-500 text-black" : "bg-edge text-slate-400"}`}>
                    {n} {a}°
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded border border-edge bg-base p-3">
              <div className="text-[11px] uppercase text-slate-500">Output • Belt PWM Speed</div>
              <div className="mt-2 font-mono text-xl font-bold">{s ? `${s.belt_speed_pct}%` : "--"}</div>
              <div className="mt-2 h-2 overflow-hidden rounded bg-edge">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${s?.belt_speed_pct || 0}%` }} />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-edge pt-4">
            <button onClick={toggleBelt} role="switch" aria-checked={running}
              className="flex items-center gap-3">
              <span className={`relative h-7 w-14 rounded-full transition-colors ${running ? "bg-emerald-500" : "bg-slate-600"}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${running ? "left-7" : "left-0.5"}`} />
              </span>
              <span className="text-sm font-semibold">
                Belt: <span className={running ? "text-emerald-400" : "text-red-400"}>{running ? "RUNNING" : "STOPPED"}</span>
              </span>
            </button>
            <button onClick={reset}
              className="ml-auto rounded border border-red-500/50 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20">
              ↺ Reset Counters
            </button>
          </div>
        </Card>

        <Card title="Counts per Color">
          <div className="h-44">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={countData} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" stroke="#0d0f12">
                  {countData.map((d) => <Cell key={d.name} fill={COLOR_HEX[d.name]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-1 text-xs">
            {countData.map((d) => (
              <div key={d.name} className="flex items-center gap-2 font-mono">
                <span className="h-3 w-3 rounded-sm" style={{ background: COLOR_HEX[d.name] }} />
                {d.name}: <b>{d.value}</b>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Charts */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card title="Bar Chart • Caps per Color">
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={countData}>
                <CartesianGrid stroke="#262c35" strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#64748b" fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#ffffff10" }} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {countData.map((d) => <Cell key={d.name} fill={COLOR_HEX[d.name]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="AI Response Time & Confidence • Last 30 Caps">
          <div className="h-60">
            <ResponsiveContainer>
              <LineChart data={last30}>
                <CartesianGrid stroke="#262c35" strokeDasharray="3 3" />
                <XAxis dataKey="n" stroke="#64748b" fontSize={12} />
                <YAxis yAxisId="l" stroke="#38bdf8" fontSize={12} />
                <YAxis yAxisId="r" orientation="right" domain={[0, 100]} stroke="#f59e0b" fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line yAxisId="l" type="monotone" dataKey="rt" name="Response (ms)" stroke="#38bdf8" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line yAxisId="r" type="monotone" dataKey="conf" name="Confidence (%)" stroke="#f59e0b" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Event log */}
      <Card title="Event Log" className="mt-3">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">{history.length} recent events</span>
          <button onClick={() => exportCsv(history)} disabled={!history.length}
            className="rounded border border-sky-500/50 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-40">
            ⬇ Export CSV
          </button>
        </div>
        <div className="max-h-72 overflow-auto rounded border border-edge">
          <table className="w-full min-w-[520px] text-left font-mono text-xs">
            <thead className="sticky top-0 bg-base text-slate-400">
              <tr>
                <th className="p-2">Timestamp</th><th className="p-2">Color</th><th className="p-2">Servo Angle</th>
                <th className="p-2">Confidence %</th><th className="p-2">Response ms</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((e) => (
                <tr key={e.id} className="border-t border-edge/60 hover:bg-white/5">
                  <td className="p-2 text-slate-400">{fmtTime(e.timestamp)}</td>
                  <td className="p-2">
                    <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_HEX[e.color] || "#64748b" }} />
                    {e.color}
                  </td>
                  <td className="p-2">{e.servo_angle}°</td>
                  <td className={`p-2 ${e.confidence_pct >= CONF_THRESHOLD ? "text-emerald-400" : "text-red-400"}`}>{e.confidence_pct.toFixed(1)}</td>
                  <td className="p-2">{e.response_time_ms.toFixed(1)}</td>
                </tr>
              ))}
              {!tableRows.length && (
                <tr><td colSpan={5} className="p-6 text-center text-slate-500">No events yet — press “Simulate Cap” or start the Pi.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <footer className="mt-4 text-center text-[11px] text-slate-600">
        Last packet: {s ? fmtTime(s.timestamp) : "--"} • Grade 12 STEM Capstone
      </footer>
    </div>
  );
}
