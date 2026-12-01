"""Example Raspberry Pi 5 client. pip install requests
Set DASHBOARD_URL to your public URL (no trailing slash)."""
import os, time, random, datetime, requests

URL = os.environ.get("DASHBOARD_URL", "http://localhost:3001")
HEADERS = {"x-api-key": os.environ["API_KEY"]} if os.environ.get("API_KEY") else {}
SERVO = {"White": 50, "Orange": 72, "Blue": 108, "Green": 130}

counts = {c: 0 for c in SERVO}
total = 0

def send(color, response_ms, confidence, cpm, belt_pct):
    global total
    counts[color] += 1
    total += 1
    payload = {
        "total_sorted": total,
        "response_time_ms": response_ms,
        "confidence_pct": confidence,
        "throughput_cpm": cpm,
        "current_state": f"{color} -> {SERVO[color]} deg",
        "belt_speed_pct": belt_pct,
        "counts": counts,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    requests.post(f"{URL}/api/telemetry", json=payload, headers=HEADERS, timeout=5)

def read_control():
    """Call regularly. Returns {'conveyor_running': bool, 'reset_counts': bool}."""
    global total
    c = requests.get(f"{URL}/api/control", headers=HEADERS, timeout=5).json()
    if c.get("reset_counts"):
        total = 0
        for k in counts: counts[k] = 0
    return c

if __name__ == "__main__":  # demo loop
    while True:
        ctl = read_control()
        if ctl["conveyor_running"]:
            send(random.choice(list(SERVO)), round(random.uniform(30, 70), 1),
                 round(random.uniform(85, 99), 1), 12.4, 50)
        time.sleep(2)
