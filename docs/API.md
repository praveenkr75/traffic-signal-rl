# API reference

Base URL: `http://127.0.0.1:8000`
All routes are under `/api`. Interactive docs: `/docs`.

Content type is `application/json` for every request with a body.

---

## 1. Health

### `GET /api/health`

```json
{
  "backend": "online",
  "database": "online",
  "sumo_available": true,
  "sumo_binary": "C:\\Program Files (x86)\\SUMO\\bin\\sumo.exe",
  "sumo_home": "C:\\Program Files (x86)\\SUMO",
  "sumo_version": "Eclipse SUMO sumo Version 1.28.0",
  "traci_available": true,
  "websocket_clients": 1,
  "server_time": "2026-12-12T05:58:00.000000"
}
```

`sumo_available` is `false` when the binary cannot be found. No simulation can start then.

---

## 2. Simulation

### `GET /api/simulation/state`

Returns the full snapshot plus the last 300 history samples.

```json
{
  "running": true,
  "paused": false,
  "status": "running",
  "mode": "rl",
  "density": "medium",
  "custom_demand": null,
  "sim_time": 45.3,
  "wall_elapsed": 45.1,
  "step_count": 453,
  "error": null,
  "sumo_available": true,
  "experiment_id": 4,
  "experiment_elapsed": 45.3,
  "metrics": {
    "vehicle_count": 12,
    "avg_waiting_time": 8.41,
    "avg_queue_length": 2.25,
    "throughput": 9,
    "total_departed": 15,
    "avg_speed": 8.3,
    "co2_emissions": 1240.5,
    "congestion_level": "low",
    "congestion_score": 12,
    "arrived_total": 9
  },
  "signal": {
    "phase": "North-South",
    "stage": "green",
    "remaining": 17,
    "green_elapsed": 15.0,
    "lights": { "north": "green", "south": "green", "east": "red", "west": "red" },
    "index": 0,
    "strategy": "DQN",
    "state_string": "gGGGgGGGrrrrrrrr"
  },
  "queues": { "north": 2, "south": 0, "east": 1, "west": 3 },
  "approach_vehicles": { "north": 4, "south": 3, "east": 2, "west": 3 },
  "vehicles": [
    { "id": "north_12.0", "x": 0.0, "y": 120.4, "a": 180.0, "v": 6.2, "lane": "north_0", "edge": "north_in" }
  ],
  "agent": { "status": "controlling", "model_loaded": true, "episodes_trained": 3, "avg_reward": -456.19, "epsilon": 0.913, "switches": 4 },
  "events": [{ "time": "05:58:01", "sim_time": 1.0, "message": "Simulation started", "level": "info" }],
  "last_sample": { "t": 45.0, "vehicles": 12, "waiting": 8.41, "queue": 2.25, "throughput": 9, "congestion": 12, "speed": 8.3, "co2": 1240.5 },
  "history_length": 45,
  "history": []
}
```

### `POST /api/simulation/start`

```json
{
  "density": "medium",
  "custom_demand": { "north": 600, "south": 600, "east": 450, "west": 450 },
  "seed": 42,
  "mode": "fixed"
}
```

`density` is `low`, `medium` or `high`. `custom_demand` is optional, in vehicles per hour per
approach. Returns `{ "ok": true, "state": { ... } }`.

Errors: `400` when SUMO is not available, `409` when a run is already active.

### `POST /api/simulation/pause`, `/resume`, `/reset`, `/stop`

No body. Each returns `{ "ok": true, "state": { ... } }`.

- `pause` keeps the SUMO process alive and freezes time.
- `resume` continues the run.
- `reset` finishes the current experiment and starts a new one with the same settings.
- `stop` finishes the experiment, closes SUMO and saves the run to the database.

### `PUT /api/simulation/mode`

```json
{ "mode": "rl" }
```

Allowed values: `fixed`, `rl`. The change reaches the running controller immediately: the
current experiment is finalised and a new one starts with the new mode.

---

## 3. Training

### `POST /api/training/start`

```json
{ "episodes": 20, "steps_per_episode": 120, "density": "medium", "seed": 42, "learning_rate": 0.001 }
```

Runs in a background thread with its own SUMO process.

### `POST /api/training/pause`, `/resume`, `/stop`

No body. `stop` saves a checkpoint before it ends the run.

### `GET /api/training/status`

```json
{
  "status": "running",
  "run_id": "20261212-055800",
  "current_episode": 4,
  "total_episodes": 20,
  "total_steps": 480,
  "epsilon": 0.73,
  "episode_reward": -320.4,
  "avg_reward": -348.2,
  "best_reward": -301.9,
  "loss": 0.0213,
  "avg_queue": 2.4,
  "avg_waiting": 12.6,
  "config": { "gamma": 0.95, "learning_rate": 0.001, "batch_size": 64 },
  "error": null,
  "elapsed_seconds": 92.4,
  "history": [{ "episode": 1, "reward": -390.1, "avg_reward": -390.1, "epsilon": 0.97, "loss": 0.03, "avg_queue": 3.1, "avg_waiting": 14.2, "steps": 120 }],
  "model_loaded": true,
  "model_info": { "episodes_trained": 3, "avg_reward": -456.19 }
}
```

### `POST /api/training/save`

Saves a manual checkpoint to `backend/models` and loads it into the live controller.

### `POST /api/training/load`

```json
{ "checkpoint_id": 2 }
```

`checkpoint_id: null` loads the active model file `backend/models/dqn_traffic.pt`.

### `GET /api/training/episodes`

Returns episodes from the database, oldest first: `{ "episodes": [ ... ] }`.

### `GET /api/models`

```json
{
  "models": [
    { "id": 2, "name": "Best episode 3", "filename": "dqn_best.pt", "episodes_trained": 3,
      "total_steps": 60, "avg_reward": -456.19, "is_best": true,
      "created_at": "2026-12-12T05:50:00", "exists": true }
  ],
  "active_model_exists": true,
  "training": { }
}
```

---

## 4. Experiments

### `GET /api/experiments?limit=200`

Returns newest first.

```json
{
  "experiments": [
    {
      "id": 4, "name": "Medium demand · RL",
      "created_at": "2026-12-12T05:58:28.389050",
      "completed_at": "2026-12-12T05:58:37.079370",
      "density": "medium", "control_mode": "rl", "status": "completed",
      "total_vehicles": 11, "avg_waiting_time": 2.75, "avg_queue_length": 2.16,
      "avg_travel_time": 56.13, "throughput": 1, "co2_emissions": 587.11,
      "avg_speed": 7.24, "congestion_level": "low", "duration_seconds": 8.5,
      "demand": { "north": 520, "south": 520, "east": 520, "west": 520 },
      "notes": ""
    }
  ]
}
```

### `GET /api/experiments/{id}`

Returns `{ "experiment": { ... } }` or `404`.

### `GET /api/experiments/compare?ids=1,2`

Returns the selected experiments: `{ "experiments": [ ... ] }`.

### `DELETE /api/experiments/{id}`

Deletes one experiment. Returns `{ "ok": true }`.

---

## 5. Analytics

### `GET /api/analytics/summary`

```json
{
  "fixed": {
    "experiments": 1, "avg_waiting_time": 1.47, "avg_queue_length": 1.16,
    "avg_travel_time": 55.07, "throughput": 23, "co2_emissions": 5311.73, "avg_speed": 9.57
  },
  "rl": {
    "experiments": 1, "avg_waiting_time": 2.75, "avg_queue_length": 2.16,
    "avg_travel_time": 56.13, "throughput": 1, "co2_emissions": 587.11, "avg_speed": 7.24
  },
  "improvement": { "avg_waiting_time": -87.07, "avg_queue_length": -86.21, "avg_travel_time": -1.93, "throughput": -95.65, "co2_emissions": 88.95 },
  "compared": true,
  "note": "Improvement percentages use saved experiments only.",
  "recent_experiments": [ ],
  "training_rewards": [ { "episode": 1, "reward": -390.1, "avg_reward": -390.1, "epsilon": 0.97, "t": "..." } ]
}
```

- Positive improvement means the DQN value is better.
- `improvement` is `null` and `compared` is `false` until both modes have a completed run.
- Only `completed` experiments are used, so a live run never skews the result.

### `GET /api/analytics/report?format=json|csv`

Downloads every completed experiment. CSV columns:
`experiment_id, created_at, density, control_mode, total_vehicles, avg_waiting_time_s,
avg_queue_length_veh, avg_travel_time_s, throughput, co2_g, congestion, duration_s`.

---

## 6. Settings

### `GET /api/settings`

Returns `{ "settings": { ... } }`:

```json
{
  "density": "medium",
  "custom_demand": null,
  "safety": { "min_green": 10, "max_green": 45, "yellow_time": 4, "all_red_time": 2, "decision_interval": 5 },
  "reward": { "queue_weight": 0.6, "wait_weight": 0.15, "switch_penalty": 3 },
  "congestion": { "moderate": 5, "high": 10, "severe": 18 },
  "rl": {
    "gamma": 0.95, "learning_rate": 0.001, "batch_size": 64, "replay_size": 50000,
    "target_update": 250, "epsilon_start": 1.0, "epsilon_end": 0.05, "epsilon_decay": 0.97
  }
}
```

### `PUT /api/settings`

```json
{ "data": { "reward": { "queue_weight": 0.8 } } }
```

The patch is deep-merged and written to `backend/data/settings.json`.

### `POST /api/settings/reset`

Restores the defaults.

---

## 7. WebSocket

`ws://127.0.0.1:8000/ws` (the Vite dev server proxies `/ws`).

Every frame is JSON:

```json
{ "type": "state", "data": { ...same shape as GET /api/simulation/state, without history... } }
{ "type": "training", "data": { ...TrainingState... } }
{ "type": "event", "data": { "time": "05:58:01", "sim_time": 1.0, "message": "Simulation started", "level": "info" } }
{ "type": "experiment_saved", "data": { "id": 4 } }
```

- `state` is sent about five times per second while a run is active.
- Events also have level `warning` or `error`.
- The client reconnects automatically after 2.5 s.
