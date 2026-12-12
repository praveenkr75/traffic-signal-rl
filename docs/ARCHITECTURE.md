# Architecture

## 1. Component diagram

```
┌──────────────────────────── Browser ────────────────────────────┐
│  React + TypeScript dashboard (Vite dev server, port 5173)       │
│                                                                  │
│  AppContext ── REST (fetch /api/*) ──┐                           │
│      │                               │                           │
│      └── WebSocket (/ws) ────────────┼── live state, training,   │
│                                      │   events                  │
│  Pages: Overview, Live Simulation,   │                           │
│  Signal Control, RL Training,        │                           │
│  Analytics, History, Settings        │                           │
└──────────────────────────────────────┼───────────────────────────┘
                                       │ HTTP + WebSocket
┌──────────────────────────────────────▼───────────────────────────┐
│  FastAPI backend (uvicorn, port 8000)                            │
│                                                                  │
│  api/routes.py ── REST endpoints                                 │
│  main.py ──────── /ws WebSocket hub (thread-safe broadcast)      │
│                                                                  │
│  SimulationManager (one thread)        TrainingManager (thread)  │
│   ├─ SUMO process + TraCI               ├─ SUMO process + TraCI  │
│   ├─ SignalController                   ├─ SUMOEnv (gym-style)  │
│   ├─ metrics and history                ├─ DQN agent + trainer  │
│   └─ experiment start/stop              └─ checkpoints to disk   │
│                                                                  │
│  SettingsStore (JSON file)     Experiments service              │
└──────────────┬──────────────────────────────┬────────────────────┘
               │                              │
      ┌────────▼────────┐            ┌────────▼────────┐
      │ SUMO 1.28       │            │ SQLite database │
      │ net.net.xml     │            │ backend/data/   │
      │ routes.rou.xml  │            │ traffic.db      │
      │ tlLogic tl0     │            └─────────────────┘
      └─────────────────┘
```

## 2. Live simulation loop

```
POST /api/simulation/start
        │
        ▼
SimulationManager.start()  ── starts a thread ──┐
                                                │
              ┌─────────────────────────────────▼──────────────────────┐
              │ 1. generate routes for the chosen density             │
              │ 2. launch sumo with the .sumocfg (headless)           │
              │ 3. connect TraCI to the TLS tl0                      │
              │ 4. create the experiment row in SQLite               │
              └─────────────────────────────────┬────────────────────┘
                                                │
                        every 0.1 s network step│
              ┌─────────────────────────────────▼────────────────────┐
              │ simulationStep()                                      │
              │  • read vehicles: position, speed, lane, waiting      │
              │  • read signals: phase, stage, lights, remaining      │
              │  • compute queues, avg waiting, avg queue, throughput │
              │  • accumulate CO2 from getCO2Emission                 │
              │  • append a history sample every N seconds            │
              │  • at the decision interval:                          │
              │       fixed mode → SUMO program advances the phase    │
              │       rl mode    → agent picks an action              │
              │                    → SignalController applies it      │
              │  • broadcast the snapshot over WebSocket              │
              └─────────────────────────────────┬────────────────────┘
                                                │
                        POST /api/simulation/stop│
              ┌─────────────────────────────────▼────────────────────┐
              │ finalise experiment (averages, travel time, CO2)      │
              │ close TraCI and SUMO, status = idle                   │
              └───────────────────────────────────────────────────────┘
```

## 3. Safe phase transitions

`SignalController.request_phase(target)`:

1. If the target equals the current direction, nothing happens.
2. If the green has not reached `min_green`, the request is rejected (`hold`).
3. If the green is older than `max_green`, the controller forces a switch.
4. Otherwise it writes the yellow state for `yellow_time` seconds, then the all-red state for
   `all_red_time` seconds, then the new green.
5. Every state string is applied with `traci.trafficlight.setRedYellowGreenState`, so the
   SUMO program is never bypassed in an unsafe way.

## 4. Training loop

```
POST /api/training/start
        │
        ▼
TrainingManager.start(config)         (own thread)
        │
        ▼
for episode in 1..N:
    SUMOEnv.reset()                   (fresh SUMO process, same network)
    for step in 1..steps_per_episode:
        state  = read queues, waiting, phase
        action = agent.select_action(state)      # epsilon-greedy
        env.step(action)                          # 5 s of SUMO time, safe switching
        reward = -(alpha*queue + beta*waiting) - switch_penalty*switched
        agent.remember(state, action, reward, next_state, done)
        agent.train_step()                        # replay + target network
    save TrainingEpisode row, update epsilon, save best checkpoint
```

Checkpoints go to `backend/models/dqn_traffic.pt` with metadata in
`backend/models/dqn_traffic.json`. `POST /api/training/load` loads a checkpoint into both the
training agent and the live controller.

## 5. Data model

| Table | Purpose |
| --- | --- |
| `experiments` | one row per run: mode, density, averages, duration, demand |
| `performance_metrics` | metric samples stored for an experiment |
| `training_episodes` | episode reward, epsilon, loss, queue and waiting per episode |
| `model_checkpoints` | filename, episodes trained, average reward, best flag |
| `simulation_configs` | saved simulation configuration |
| `app_settings` | optional key/value settings rows |

## 6. Threading rules

- The simulation thread owns its TraCI connection; the API thread never calls TraCI.
- `TrainingManager` uses its own SUMO process so training never disturbs a live run.
- The WebSocket hub broadcasts with `broadcast_threadsafe`, which copies the client list and
  schedules the send on the event loop.
- `SettingsStore` and the managers use locks around their mutable state.
