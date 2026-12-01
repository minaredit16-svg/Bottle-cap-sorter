# AI Bottle Cap Sorter – Industrial IoT Dashboard

React + Vite + Tailwind + Recharts frontend, Express backend (in-memory + `server/data.json`). One service serves both API and UI, so you deploy **one** thing.

## Run locally
```bash
npm install
npm run build
npm start            # http://localhost:3001
```
Dev mode (hot reload): `npm run server` in one terminal, `npm run client` in another (http://localhost:5173).
Click **Simulate Cap** to test without the Pi.

## API
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/telemetry` | Pi sends the sorting payload |
| GET | `/api/telemetry` | Dashboard state + history (polled every 1 s) |
| POST | `/api/control` | `{"conveyor_running":true/false}` or `{"reset_counts":true}` |
| GET | `/api/control` | Pi reads commands. `reset_counts` is one-shot (clears after read) |
| POST | `/api/simulate` | Demo cap (header button) |

Optional security: set env var `API_KEY`; the Pi must then send header `x-api-key` on POST telemetry / GET control.

## Deploy to Render (free, public URL)
1. Push this folder to a GitHub repo (`git init`, `git add .`, `git commit`, `git push`).
2. Go to https://render.com → **New → Blueprint** (uses `render.yaml`) or **New → Web Service**, pick the repo.
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
3. Wait for the deploy. Your URL will be like `https://cap-sorter-dashboard.onrender.com`.
4. Check `https://<your-url>/api/health` returns `{"ok":true}`.

Notes:
- Free tier sleeps after ~15 min idle (first request takes ~50 s). Open the dashboard before your demo, or have the Pi post every few seconds to keep it awake.
- Free-tier disk is ephemeral: history resets on redeploy/restart. **Export CSV** before that for your evidence.
- Railway works the same way (same build/start commands; it sets `PORT` automatically).

## Raspberry Pi 5
```bash
pip install requests
export DASHBOARD_URL=https://cap-sorter-dashboard.onrender.com
python pi/pi_client_example.py
```
Or from any code: `requests.post(URL + "/api/telemetry", json=payload)` with the exact payload format you specified. Poll `GET /api/control` every ~1 s: stop the belt when `conveyor_running` is false, and zero your counters when `reset_counts` is true.
Curl test:
```bash
curl -X POST $DASHBOARD_URL/api/telemetry -H "Content-Type: application/json" -d '{"total_sorted":14,"response_time_ms":42.5,"confidence_pct":94.2,"throughput_cpm":12.4,"current_state":"Blue -> 108 deg","belt_speed_pct":50,"counts":{"White":3,"Orange":4,"Blue":5,"Green":2},"timestamp":"2026-12-01T12:00:00Z"}'
```
