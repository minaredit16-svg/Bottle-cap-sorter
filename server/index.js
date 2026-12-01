import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const API_KEY = process.env.API_KEY || ""; // optional: protects Pi-facing endpoints
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");
const MAX_HISTORY = 500;

const SERVO = { White: 50, Orange: 72, Center: 90, Blue: 108, Green: 130 };
const COLORS = ["White", "Orange", "Blue", "Green"];
const zeroCounts = () => ({ White: 0, Orange: 0, Blue: 0, Green: 0 });

let db = {
  state: null,
  history: [],
  control: { conveyor_running: true, reset_counts: false },
  lastReceived: null,
};

try {
  if (fs.existsSync(DATA_FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) };
} catch (e) {
  console.warn("Could not load data file:", e.message);
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(DATA_FILE, JSON.stringify(db), (err) => err && console.warn("persist failed:", err.message));
  }, 500);
}

function parseState(s = "") {
  const m = /([A-Za-z]+)\s*->\s*(\d+(?:\.\d+)?)/.exec(s);
  const color = m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : "Center";
  const angle = m ? Number(m[2]) : SERVO[color] ?? 90;
  return { color, angle };
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

function ingest(p) {
  const { color, angle } = parseState(p.current_state);
  const counts = { ...zeroCounts(), ...(p.counts || {}) };
  const prevTotal = db.state?.total_sorted ?? 0;
  const state = {
    total_sorted: num(p.total_sorted),
    response_time_ms: num(p.response_time_ms),
    confidence_pct: num(p.confidence_pct),
    throughput_cpm: num(p.throughput_cpm),
    current_state: String(p.current_state ?? "Idle"),
    belt_speed_pct: num(p.belt_speed_pct),
    counts,
    timestamp: p.timestamp || new Date().toISOString(),
    color,
    servo_angle: angle,
  };
  // Log an event whenever total increased (a new cap was sorted) or first packet
  if (state.total_sorted !== prevTotal || db.history.length === 0) {
    db.history.push({
      id: Date.now() + Math.random(),
      timestamp: state.timestamp,
      color,
      servo_angle: angle,
      confidence_pct: state.confidence_pct,
      response_time_ms: state.response_time_ms,
      total_sorted: state.total_sorted,
    });
    if (db.history.length > MAX_HISTORY) db.history.splice(0, db.history.length - MAX_HISTORY);
  }
  db.state = state;
  db.lastReceived = Date.now();
  persist();
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "100kb" }));

function auth(req, res, next) {
  if (!API_KEY) return next();
  if (req.get("x-api-key") === API_KEY) return next();
  res.status(401).json({ error: "invalid or missing x-api-key" });
}

// Pi -> cloud
app.post("/api/telemetry", auth, (req, res) => {
  const b = req.body;
  if (!b || typeof b !== "object" || b.total_sorted === undefined)
    return res.status(400).json({ error: "invalid payload" });
  ingest(b);
  res.json({ ok: true, control: db.control });
});

// Dashboard polls this
app.get("/api/telemetry", (_req, res) => {
  res.json({
    state: db.state,
    history: db.history.slice(-200),
    control: db.control,
    online: db.lastReceived ? Date.now() - db.lastReceived < 5000 : false,
    last_received: db.lastReceived,
    server_time: Date.now(),
  });
});

// Dashboard -> cloud
app.post("/api/control", (req, res) => {
  const { conveyor_running, reset_counts } = req.body || {};
  if (typeof conveyor_running === "boolean") db.control.conveyor_running = conveyor_running;
  if (reset_counts === true) {
    db.control.reset_counts = true; // Pi sees this once on GET /api/control
    db.history = [];
    if (db.state) {
      db.state = { ...db.state, total_sorted: 0, counts: zeroCounts() };
    }
  }
  persist();
  res.json({ ok: true, control: db.control });
});

// Pi reads this. reset_counts is one-shot: cleared after the Pi reads it.
app.get("/api/control", auth, (_req, res) => {
  const out = { ...db.control };
  if (db.control.reset_counts) {
    db.control.reset_counts = false;
    persist();
  }
  res.json(out);
});

// Demo mode: fake a sorted cap
app.post("/api/simulate", (_req, res) => {
  const prev = db.state || { total_sorted: 0, counts: zeroCounts() };
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const counts = { ...zeroCounts(), ...prev.counts };
  counts[color] += 1;
  ingest({
    total_sorted: prev.total_sorted + 1,
    response_time_ms: +(30 + Math.random() * 40).toFixed(1),
    confidence_pct: +(82 + Math.random() * 17).toFixed(1),
    throughput_cpm: +(10 + Math.random() * 5).toFixed(1),
    current_state: `${color} -> ${SERVO[color]} deg`,
    belt_speed_pct: db.control.conveyor_running ? 50 : 0,
    counts,
    timestamp: new Date().toISOString(),
  });
  res.json({ ok: true });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Serve built frontend
const dist = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.listen(PORT, () => console.log(`Cap sorter API listening on :${PORT}`));
