# Traffic Signal Optimization Using Reinforcement Learning

A full-stack final-year project that trains a Deep Q-Network (DQN) to control the traffic
signals of a four-way intersection in the **SUMO** traffic simulator. The dashboard is a
smart-city command center that shows the real simulation, the real signal states, and the
real measured metrics.

Every number in the dashboard comes from a running SUMO process through **TraCI**. There
are no mock values and no invented improvement percentages.

---

## 1. What the system does

- Loads a real SUMO network with one signalized four-way intersection (`tl0`).
- Runs the simulation headless, step by step, in real time on the backend.
- Controls the lights in two real modes:
  - **Fixed-time** — the SUMO program inside the network file: 32 s NS green, 4 s yellow,
    2 s all-red, 32 s EW green, 4 s yellow, 2 s all-red.
  - **DQN adaptive** — a PyTorch agent chooses one of three actions at every decision step:
    NS green, EW green, or keep the current phase.
- Inserts a safe yellow and all-red stage before every conflicting green, and respects the
  minimum and maximum green times.
- Trains the agent against its own SUMO process with a replay buffer, a target network and
  epsilon-greedy exploration.
- Saves every run as an experiment in SQLite and compares fixed-time with DQN only when
  both modes have at least one completed run.

### Reward

```
R(t) = -[ alpha * total_queue + beta * average_waiting ] - switch_penalty * switched
```

`alpha`, `beta` and the switch penalty are configurable in **Settings**.

### Observation and action space

| Item | Value |
| --- | --- |
| Observation | 6 values: N/S/E/W queue length (÷30), average waiting (÷120), current phase index |
| Actions | 0 = NS green, 1 = EW green, 2 = maintain current phase |
| Step | 5 simulated seconds per decision in both live and training runs |
| Network | 1 DQN, 3 layers, replay buffer, target network, Adam |

---

## 2. Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide, Framer Motion |
| Backend | Python 3.11+, FastAPI, WebSocket, SQLAlchemy |
| Simulation | SUMO 1.28 and TraCI |
| Machine learning | PyTorch (CPU is enough), NumPy |
| Database | SQLite (a PostgreSQL URL also works through `DATABASE_URL`) |

---

## 3. Project structure

```
.
├── backend/
│   ├── app/
│   │   ├── api/routes.py            REST endpoints + analytics + report export
│   │   ├── core/config.py           paths, SUMO discovery, env vars
│   │   ├── core/settings_store.py   runtime settings with JSON persistence
│   │   ├── db/                      SQLAlchemy models and session
│   │   ├── rl/dqn.py                network, replay buffer, target network
│   │   ├── rl/trainer.py            training thread, checkpoints
│   │   ├── services/                experiment saving, shared singletons
│   │   ├── simulation/manager.py    live SUMO loop, metrics, WebSocket broadcast
│   │   ├── simulation/env.py        gym-style environment for training
│   │   ├── simulation/signal_controller.py  safe phase transitions
│   │   ├── simulation/state.py      queues, waiting time, observation
│   │   ├── simulation/demand.py     route generation per density
│   │   └── main.py                  FastAPI app, CORS, WebSocket endpoint
│   ├── scripts/smoke_sim.py         standalone SUMO + TraCI smoke test
│   ├── sim/                         network, TLS program, routes, sumocfg
│   ├── models/                      saved checkpoints (created at runtime)
│   ├── data/                        SQLite database and settings (runtime)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   └── src/
│       ├── components/              layout, UI kit, charts, live SVG intersection
│       ├── context/AppContext.tsx   REST + WebSocket state
│       ├── lib/                     API client and formatters
│       └── pages/                   Overview, Live Simulation, Signal Control,
│                                    RL Training, Analytics, Experiment History, Settings
└── docs/
    ├── API.md
    ├── ARCHITECTURE.md
    └── TESTING.md
```

---

## 4. Installation

### 4.1 Requirements

- Windows, Linux or macOS
- Python 3.11 or newer
- Node.js 18 or newer
- SUMO 1.28 (or a compatible 1.2x release) with TraCI

### 4.2 Install SUMO

Windows: run the installer from <https://eclipse.dev/sumo/> and keep the default folder
`C:\Program Files (x86)\SUMO`. On Linux: `sudo apt install sumo sumo-tools`.
macOS: `brew install sumo`.

Check that it works:

```bash
sumo --version
```

Set `SUMO_HOME` to the SUMO folder (the folder that contains `bin` and `tools`).

### 4.3 Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # then edit SUMO_HOME if needed
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000/docs> to see the interactive API documentation.

### 4.4 Frontend

```bash
cd frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. The dev server proxies `/api` and `/ws` to
`127.0.0.1:8000`.

Production build: `npm run build`, then serve `frontend/dist` from any static server and
point `/api` and `/ws` at the backend.

### 4.5 Environment variables

`backend/.env.example` lists every supported value:

| Variable | Meaning | Default |
| --- | --- | --- |
| `SUMO_HOME` | SUMO installation folder | `C:\Program Files (x86)\SUMO` |
| `SUMO_BINARY` | Full path to `sumo` if it is not in `SUMO_HOME/bin` | auto-detected |
| `DATABASE_URL` | SQLAlchemy database URL | SQLite in `backend/data/traffic.db` |

The backend reads these from the process environment (a `.env` file works when you export
it, for example with `python-dotenv`, or set them in your shell).

---

## 5. Using the dashboard

1. **Overview** — live intersection map, queues, congestion gauge, controller card.
2. **Live Simulation** — start, pause, resume, reset and stop a run, switch density and
   control mode, watch the event log.
3. **Signal Control** — current lights, phase, TLS state string, action space, reward
   formula and the fixed-time program table.
4. **RL Training** — set episodes, steps, learning rate, start or pause training, watch
   reward and loss, save and load checkpoints.
5. **Analytics** — fixed-time vs DQN comparison with real averages, JSON and CSV report
   downloads.
6. **Experiment History** — every run with full details, delete rows.
7. **Settings** — safety timings, reward weights, congestion thresholds, demand profile and
   DQN hyperparameters.

### Honest reporting rules

- Improvement percentages appear only when at least one fixed-time and one DQN experiment
  are completed.
- Travel time shows "not recorded" when no vehicle finished its trip.
- If SUMO is missing, the dashboard says so and no simulation starts.

---

## 6. How a run is recorded

Stopping a simulation, changing the control mode or pressing reset finalises the current
experiment:

- the run is written to the `experiments` table with the averages measured during the run,
- a new experiment starts for the new control mode,
- the agent keeps its trained weights; `Load model` applies a checkpoint to the live
  controller.

---

## 7. Documentation

- [docs/API.md](docs/API.md) — every REST endpoint and the WebSocket protocol
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — components and data flow diagram
- [docs/TESTING.md](docs/TESTING.md) — smoke tests, API tests and a manual test plan

---

## 8. Notes for the report

- The intersection is synthetic but the simulation, the controller and the learning are real.
- Simulation and training both use SUMO, not a simplified model.
- Short training runs (a few hundred episodes) give the agent a starting policy; long runs
  give lower waiting times. Report the numbers your own runs produce.
