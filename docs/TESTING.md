# Testing guide

## 1. Prerequisites

- SUMO installed and `SUMO_HOME` set
- Backend dependencies installed
- Backend running on `127.0.0.1:8000`
- Frontend built or running on `127.0.0.1:5173`

## 2. Automated checks

### 2.1 Backend imports

```bash
cd backend
python -m compileall -q app
```

No output means every module compiles.

### 2.2 SUMO + TraCI smoke test

```bash
cd backend
python scripts/smoke_sim.py
```

This test starts SUMO directly, reads state, performs a safe yellow/all-red switch and runs
60 decision steps. It fails clearly when SUMO or TraCI is missing.

### 2.3 API smoke test

```bash
# health
curl http://127.0.0.1:8000/api/health

# start a fixed-time run
curl -X POST http://127.0.0.1:8000/api/simulation/start \
  -H "Content-Type: application/json" \
  -d '{"density":"medium","seed":42,"mode":"fixed"}'

# wait 20 seconds, then read the live state
curl http://127.0.0.1:8000/api/simulation/state

# switch to the DQN controller
curl -X PUT http://127.0.0.1:8000/api/simulation/mode \
  -H "Content-Type: application/json" -d '{"mode":"rl"}'

# stop and save the experiment
curl -X POST http://127.0.0.1:8000/api/simulation/stop

# check the saved runs and the comparison
curl http://127.0.0.1:8000/api/experiments
curl http://127.0.0.1:8000/api/analytics/summary
```

Expected:

- `health` reports `sumo_available: true` and `database: "online"`.
- `state` shows increasing `sim_time`, real `vehicles`, and a `state_string` from the TLS.
- After the mode switch the state has `mode: "rl"` and a new `experiment_id`.
- `experiments` contains one `fixed` and one `rl` row with `status: "completed"`.
- `analytics/summary` has `compared: true` and non-null `improvement` values.

### 2.4 Training smoke test

```bash
curl -X POST http://127.0.0.1:8000/api/training/start \
  -H "Content-Type: application/json" \
  -d '{"episodes":3,"steps_per_episode":20,"density":"medium","seed":42}'

curl http://127.0.0.1:8000/api/training/status
curl http://127.0.0.1:8000/api/models
```

Expected: episodes increase, epsilon drops below 1.0, a checkpoint appears in
`backend/models` and in the `models` list.

### 2.5 Frontend build

```bash
cd frontend
npm run build
```

TypeScript and Vite must finish without errors.

## 3. Manual test plan

| # | Step | Expected result |
| --- | --- | --- |
| 1 | Open `/` | Header, sidebar and stat cards render; values are 0 when idle |
| 2 | Press **Start simulation** | Status changes to Running, vehicles move, clock advances |
| 3 | Watch the map | Vehicles follow the roads; lights match the TLS state string |
| 4 | Press **Pause**, then **Resume** | Clock freezes, then continues; no error |
| 5 | Switch to **DQN** | State string changes, agent card shows epsilon and switches |
| 6 | Press **Stop** | Run is saved; history page shows a new experiment |
| 7 | Repeat with **Fixed-time** | Second experiment appears with mode Fixed |
| 8 | Open **Analytics** | Averages per mode and improvement values appear |
| 9 | Download JSON and CSV | Files contain the same experiments as the table |
| 10 | Open **RL Training**, start 3 episodes | Reward and loss charts fill, epsilon falls |
| 11 | Save a model, then load it | Toast confirms; model list shows the checkpoint |
| 12 | Open **Settings** and save | Values persist after a page reload |
| 13 | Resize to phone width | Sidebar collapses into a menu button; cards stack |
| 14 | Stop the backend, reload the page | Header shows "Offline"; no fake values appear |

## 4. Failure cases to check

- **SUMO missing** — `/api/health` returns `sumo_available: false`, and start returns 400 with
  a clear message. The dashboard shows a red banner.
- **Start twice** — the second start returns 409.
- **No completed experiments** — analytics shows "Needs both modes" and no percentages.
- **Travel time** — shows "not recorded" when no vehicle has finished a trip.

## 5. What is not tested automatically

- Visual appearance and animation smoothness (manual check).
- Long training runs (hours) and convergence quality.
- PostgreSQL behaviour; the code uses standard SQLAlchemy but the project uses SQLite.
