from __future__ import annotations

import json
import threading
import time
import uuid
from datetime import datetime
from typing import Any

import traci

from app.core.config import (
    MODEL_DIR,
    MODEL_FILE,
    ROUTES_FILE,
    SIM_DIR,
    SIM_STEP_LENGTH,
    SUMO_BINARY,
    SUMO_CONFIG,
    TLS_ID,
)
from app.rl.dqn import DQNAgent
from app.services.experiments import create_experiment, finalize_experiment
from app.simulation.demand import write_routes
from app.simulation.signal_controller import ALL_RED, SignalController
from app.simulation.state import (
    build_observation,
    get_approach_vehicles,
    get_avg_speed,
    get_avg_waiting,
    get_co2_rate,
    get_queues,
    get_vehicle_positions,
    signal_summary,
)


class SimulationManager:
    """Runs a real SUMO simulation through TraCI and broadcasts live state."""

    def __init__(self, settings_store, broadcaster, session_factory) -> None:
        self.settings_store = settings_store
        self.broadcaster = broadcaster
        self.session_factory = session_factory
        self.lock = threading.RLock()
        self.conn = None
        self.label: str | None = None
        self.thread: threading.Thread | None = None
        self.running = False
        self.paused = False
        self.status = "idle"
        self.error: str | None = None
        self.mode = "fixed"
        self.density = "medium"
        self.custom_demand: dict[str, int] | None = None
        self.seed = 42
        self.sim_time = 0.0
        self.step_count = 0
        self.vehicle_count = 0
        self.queues = {"north": 0, "south": 0, "east": 0, "west": 0}
        self.approach_vehicles = {"north": 0, "south": 0, "east": 0, "west": 0}
        self.avg_waiting = 0.0
        self.avg_speed = 0.0
        self.avg_queue = 0.0
        self.throughput = 0
        self.arrived_total = 0
        self.total_departed = 0
        self.co2_total = 0.0
        self.vehicles: list[dict[str, Any]] = []
        self.history: list[dict[str, Any]] = []
        self.events: list[dict[str, Any]] = []
        self.controller: SignalController | None = None
        self.last_decision_time = 0.0
        self.fixed_clear_remaining = 0.0
        self.program_active = True
        self.experiment_id: int | None = None
        self.experiment_started_at = time.time()
        self.experiment_start_time = 0.0
        self.exp_samples: list[dict[str, Any]] = []
        self.exp_arrived_base = 0
        self.exp_departed_base = 0
        self.exp_co2_base = 0.0
        self.depart_times: dict[str, float] = {}
        self.travel_total = 0.0
        self.trips_completed = 0
        self.started_wall_time: float | None = None
        self.current_signal: dict[str, Any] = {
            "phase": "North-South",
            "stage": "GREEN",
            "remaining": 0,
            "green_elapsed": 0,
            "lights": {"north": "green", "south": "green", "east": "red", "west": "red"},
            "index": 0,
            "strategy": "Fixed-time",
        }
        self.last_phase_name = ""
        self.agent = DQNAgent(settings_store.get().get("rl"))
        self.agent_loaded = self._load_model_quietly()
        self.model_info: dict[str, Any] = self._read_model_meta()

    # -------------------------------------------------------------- helpers
    def _load_model_quietly(self) -> bool:
        if not MODEL_FILE.exists():
            return False
        try:
            self.agent.load(MODEL_FILE)
            return True
        except Exception:
            return False

    def _read_model_meta(self) -> dict[str, Any]:
        meta_path = MODEL_DIR / "dqn_traffic.json"
        if meta_path.exists():
            try:
                return json.loads(meta_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                return {}
        return {}

    def load_active_model(self) -> bool:
        loaded = self._load_model_quietly()
        self.agent_loaded = loaded
        self.model_info = self._read_model_meta()
        self._broadcast_state()
        return loaded

    def _log(self, message: str, level: str = "info") -> None:
        event = {
            "time": datetime.utcnow().isoformat(),
            "sim_time": round(self.sim_time, 1),
            "message": message,
            "level": level,
        }
        with self.lock:
            self.events.append(event)
            self.events = self.events[-40:]
        self.broadcaster.broadcast_threadsafe({"type": "event", "data": event})

    # ----------------------------------------------------------------- flow
    def start(
        self,
        density: str = "medium",
        custom_demand: dict[str, int] | None = None,
        seed: int = 42,
        mode: str | None = None,
    ) -> dict[str, Any]:
        if SUMO_BINARY is None:
            raise RuntimeError(
                "SUMO is not installed. Install Eclipse SUMO, set SUMO_HOME, then restart the backend."
            )
        with self.lock:
            if self.running:
                return self.snapshot()
            if mode:
                self.mode = mode
            self.density = density
            self.custom_demand = custom_demand
            self.seed = seed
            self.error = None

        demand = write_routes(ROUTES_FILE, density, custom_demand)
        self._close_connection()
        self._start_connection()

        with self.lock:
            self.started_wall_time = time.time()
            self.sim_time = 0.0
            self.step_count = 0
            self.vehicle_count = 0
            self.queues = {"north": 0, "south": 0, "east": 0, "west": 0}
            self.approach_vehicles = {"north": 0, "south": 0, "east": 0, "west": 0}
            self.avg_waiting = 0.0
            self.avg_queue = 0.0
            self.avg_speed = 0.0
            self.arrived_total = 0
            self.throughput = 0
            self.total_departed = 0
            self.co2_total = 0.0
            self.vehicles = []
            self.history = []
            self.events = []
            self.depart_times = {}
            self.travel_total = 0.0
            self.trips_completed = 0
            self.experiment_id = None
            self.fixed_clear_remaining = 0.0
            self.last_decision_time = 0.0
            self.running = True
            self.paused = False
            self.status = "running"

        if self.mode == "rl":
            self.controller = SignalController(self.settings_store.get().get("safety", {}))
            self.controller.reset(self.conn)
            self.program_active = False
        else:
            self.conn.trafficlight.setProgram(TLS_ID, "fixed")
            self.controller = None
            self.program_active = True
        self._new_experiment(demand)
        self._log(f"Simulation started · {density} demand · {self.mode.upper()} control")
        self.thread = threading.Thread(target=self._loop, name="sumo-live", daemon=True)
        self.thread.start()
        return self.snapshot()

    def _start_connection(self) -> None:
        self.label = f"live-{uuid.uuid4().hex[:8]}"
        cmd = [
            SUMO_BINARY,
            "-c",
            str(SUMO_CONFIG),
            "--step-length",
            str(SIM_STEP_LENGTH),
            "--seed",
            str(self.seed),
            "--no-step-log",
            "true",
            "--no-warnings",
            "true",
        ]
        try:
            traci.start(cmd, label=self.label)
            self.conn = traci.getConnection(self.label)
        except Exception as exc:
            self.status = "error"
            self.error = f"SUMO failed to start: {exc}"
            raise RuntimeError(self.error) from exc

    def _close_connection(self) -> None:
        if self.conn is not None:
            try:
                self.conn.close()
            except Exception:
                pass
            self.conn = None

    def pause(self) -> dict[str, Any]:
        with self.lock:
            if self.running and not self.paused:
                self.paused = True
                self.status = "paused"
        self._log("Simulation paused")
        self._broadcast_state()
        return self.snapshot()

    def resume(self) -> dict[str, Any]:
        with self.lock:
            if self.running and self.paused:
                self.paused = False
                self.status = "running"
        self._log("Simulation resumed")
        self._broadcast_state()
        return self.snapshot()

    def stop(self, finalize: bool = True) -> dict[str, Any]:
        with self.lock:
            self.running = False
            self.paused = False
        thread = self.thread
        if thread and thread.is_alive() and thread is not threading.current_thread():
            thread.join(timeout=6)
        self._close_connection()
        if finalize:
            self._finalize_experiment()
        with self.lock:
            self.status = "idle"
            self.started_wall_time = None
            self.vehicles = []
            self.current_signal = {
                **self.current_signal,
                "remaining": 0,
                "lights": {"north": "red", "south": "red", "east": "red", "west": "red"},
            }
        self._log("Simulation stopped")
        self._broadcast_state()
        return self.snapshot()

    def reset(self) -> dict[str, Any]:
        density = self.density
        custom = self.custom_demand
        seed = self.seed
        self.stop(finalize=True)
        with self.lock:
            self.history = []
            self.events = []
            self.queues = {"north": 0, "south": 0, "east": 0, "west": 0}
            self.vehicle_count = 0
            self.avg_waiting = 0.0
            self.avg_queue = 0.0
            self.throughput = 0
            self.co2_total = 0.0
            self.sim_time = 0.0
            self.step_count = 0
        return self.start(density=density, custom_demand=custom, seed=seed)

    def set_mode(self, mode: str) -> dict[str, Any]:
        if mode not in {"fixed", "rl"}:
            raise ValueError("mode must be 'fixed' or 'rl'")
        with self.lock:
            if mode == self.mode:
                return self.snapshot()
            self._finalize_experiment()
            self.mode = mode
            self.last_decision_time = self.sim_time
            if self.running and self.conn is not None:
                if mode == "rl":
                    self.controller = SignalController(self.settings_store.get().get("safety", {}))
                    self.controller.reset(self.conn)
                    self.program_active = False
                    self._new_experiment(None, mode="rl")
                else:
                    self.conn.trafficlight.setRedYellowGreenState(TLS_ID, ALL_RED)
                    self.fixed_clear_remaining = 2.0
                    self.program_active = False
                    self._new_experiment(None, mode="fixed")
            self.status = "running" if self.running and not self.paused else self.status
        self._log(f"Control mode switched to {mode.upper()}")
        self._broadcast_state()
        return self.snapshot()

    def _new_experiment(self, demand: dict[str, int] | None, mode: str | None = None) -> None:
        try:
            with self.session_factory() as db:
                row = create_experiment(
                    db,
                    density=self.density,
                    control_mode=mode or self.mode,
                    demand=demand or self.custom_demand,
                )
                self.experiment_id = row.id
        except Exception as exc:
            self.experiment_id = None
            self._log(f"Could not create experiment record: {exc}", "error")
        self.experiment_started_at = time.time()
        self.experiment_start_time = self.sim_time
        self.exp_samples = []
        self.exp_arrived_base = self.arrived_total
        self.exp_departed_base = self.total_departed
        self.exp_co2_base = self.co2_total

    def _finalize_experiment(self) -> None:
        experiment_id = self.experiment_id
        if experiment_id is None:
            return
        samples = list(self.exp_samples)
        avg_waiting = round(sum(s["waiting"] for s in samples) / len(samples), 2) if samples else self.avg_waiting
        avg_queue = round(sum(s["queue"] for s in samples) / len(samples), 2) if samples else self.avg_queue
        avg_speed = round(sum(s["speed"] for s in samples) / len(samples), 2) if samples else self.avg_speed
        co2 = round(self.co2_total - self.exp_co2_base, 2)
        throughput = max(0, self.arrived_total - self.exp_arrived_base)
        total_vehicles = max(0, self.total_departed - self.exp_departed_base)
        travel_time = round(self.travel_total / self.trips_completed, 2) if self.trips_completed else None
        duration = round(self.sim_time - self.experiment_start_time, 1)
        congestion = self._congestion_level(avg_queue)
        metrics = {
            "status": "completed",
            "total_vehicles": total_vehicles,
            "avg_waiting_time": avg_waiting,
            "avg_queue_length": avg_queue,
            "avg_travel_time": travel_time,
            "throughput": throughput,
            "co2_emissions": co2,
            "avg_speed": avg_speed,
            "congestion_level": congestion,
            "duration_seconds": duration,
        }
        self.experiment_id = None
        try:
            with self.session_factory() as db:
                finalize_experiment(db, experiment_id, metrics)
            self._log(f"Experiment #{experiment_id} saved · {self.mode.upper()} control")
            self.broadcaster.broadcast_threadsafe({"type": "experiment_saved", "data": {"id": experiment_id}})
        except Exception as exc:
            self._log(f"Could not save experiment: {exc}", "error")

    # -------------------------------------------------------------- live loop
    def _loop(self) -> None:
        last_broadcast = 0.0
        while True:
            with self.lock:
                if not self.running:
                    break
                paused = self.paused
            if paused:
                time.sleep(0.05)
                continue

            cycle_start = time.perf_counter()
            try:
                self.conn.simulationStep()
            except Exception as exc:
                with self.lock:
                    self.error = f"SUMO connection lost: {exc}"
                    self.status = "error"
                    self.running = False
                self._log(self.error, "error")
                self._broadcast_state()
                break

            with self.lock:
                try:
                    self.sim_time = float(self.conn.simulation.getTime())
                    self.step_count += 1
                    self._apply_control(SIM_STEP_LENGTH)
                    self._collect()
                except Exception as exc:
                    self.error = f"Simulation step failed: {exc}"
                    self.status = "error"
                    self.running = False
                    self._log(self.error, "error")
                    break

            now = time.time()
            if now - last_broadcast >= 0.2:
                self._broadcast_state()
                last_broadcast = now

            elapsed = time.perf_counter() - cycle_start
            time.sleep(max(0.0, SIM_STEP_LENGTH - elapsed))

        with self.lock:
            if self.status not in {"error"}:
                self.status = "idle"

    def _apply_control(self, dt: float) -> None:
        if self.conn is None:
            return
        if self.mode == "fixed":
            if self.fixed_clear_remaining > 0:
                self.conn.trafficlight.setRedYellowGreenState(TLS_ID, ALL_RED)
                self.fixed_clear_remaining -= dt
                if self.fixed_clear_remaining <= 0:
                    self.conn.trafficlight.setProgram(TLS_ID, "fixed")
                    self.program_active = True
            return

        if self.controller is None:
            return
        self.controller.tick(self.conn, dt)
        if (
            self.controller.stage == "green"
            and self.controller.green_elapsed >= self.controller.min_green
            and self.sim_time - self.last_decision_time >= float(
                self.settings_store.get().get("safety", {}).get("decision_interval", 5.0)
            )
        ):
            self.last_decision_time = self.sim_time
            observation = build_observation(self.conn, self.controller.observing_phase)
            action = self.agent.act(observation, explore=False)
            if action in (0, 1):
                switched = self.controller.request_phase(action, self.conn)
                if switched:
                    target = "North-South" if action == 0 else "East-West"
                    self._log(f"DQN requested {target} green · safe transition started")

    def _collect(self) -> None:
        conn = self.conn
        now = self.sim_time
        ids = conn.vehicle.getIDList()
        self.vehicle_count = len(ids)

        for vehicle_id in conn.simulation.getDepartedIDList():
            self.depart_times[vehicle_id] = now
            self.total_departed += 1
        for vehicle_id in conn.simulation.getArrivedIDList():
            depart = self.depart_times.pop(vehicle_id, None)
            if depart is not None:
                self.travel_total += max(0.0, now - depart)
                self.trips_completed += 1
            self.arrived_total += 1

        self.throughput = self.arrived_total
        self.queues = get_queues(conn)
        self.approach_vehicles = get_approach_vehicles(conn)
        self.avg_queue = round(sum(self.queues.values()) / 4.0, 2)
        self.current_signal = signal_summary(conn, now, self.mode, self.controller)

        if self.step_count % 2 == 0:
            self.vehicles = get_vehicle_positions(conn)
        if self.step_count % 4 == 0:
            self.avg_waiting = get_avg_waiting(conn)
            self.avg_speed = get_avg_speed(conn)

        if self.step_count % 10 == 0:
            co2_rate = get_co2_rate(conn)
            self.co2_total += co2_rate * 1.0 / 1000.0
            sample = {
                "t": round(now, 1),
                "vehicles": self.vehicle_count,
                "waiting": round(self.avg_waiting, 2),
                "queue": self.avg_queue,
                "throughput": self.throughput,
                "congestion": self._congestion_score(self.avg_queue),
                "speed": round(self.avg_speed, 2),
                "co2": round(self.co2_total, 1),
            }
            self.history.append(sample)
            self.history = self.history[-600:]
            self.exp_samples.append(sample)

        phase_name = self.current_signal.get("phase", "")
        stage = self.current_signal.get("stage", "")
        if (phase_name, stage) != (self.last_phase_name, getattr(self, "_last_stage", "")):
            if self.last_phase_name:
                self._log(f"Signal phase → {phase_name} ({stage})")
            self.last_phase_name = phase_name
            self._last_stage = stage

    def _congestion_score(self, avg_queue: float) -> int:
        return int(min(100, round(avg_queue / 18.0 * 100)))

    def _congestion_level(self, avg_queue: float) -> str:
        thresholds = self.settings_store.get().get("congestion", {})
        if avg_queue >= float(thresholds.get("severe", 18)):
            return "severe"
        if avg_queue >= float(thresholds.get("high", 10)):
            return "high"
        if avg_queue >= float(thresholds.get("moderate", 5)):
            return "moderate"
        return "low"

    # ---------------------------------------------------------------- output
    def _broadcast_state(self) -> None:
        try:
            self.broadcaster.broadcast_threadsafe({"type": "state", "data": self.snapshot()})
        except Exception:
            pass

    def snapshot(self) -> dict[str, Any]:
        with self.lock:
            congestion_level = self._congestion_level(self.avg_queue)
            congestion_score = self._congestion_score(self.avg_queue)
            signal = dict(self.current_signal)
            agent = {
                "status": "controlling" if self.mode == "rl" and self.running else "standby",
                "model_loaded": self.agent_loaded,
                "episodes_trained": self.model_info.get("episodes_trained", 0),
                "avg_reward": self.model_info.get("avg_reward"),
            }
            if self.mode == "rl" and self.controller is not None:
                agent["epsilon"] = round(self.agent.epsilon, 3)
                agent["switches"] = self.controller.switch_count
            return {
                "running": self.running,
                "paused": self.paused,
                "status": self.status,
                "mode": self.mode,
                "density": self.density,
                "custom_demand": self.custom_demand,
                "sim_time": round(self.sim_time, 1),
                "wall_elapsed": round(time.time() - self.started_wall_time, 1) if self.started_wall_time else 0,
                "step_count": self.step_count,
                "error": self.error,
                "sumo_available": SUMO_BINARY is not None,
                "experiment_id": self.experiment_id,
                "experiment_elapsed": round(self.sim_time - self.experiment_start_time, 1) if self.experiment_id else 0,
                "metrics": {
                    "vehicle_count": self.vehicle_count,
                    "avg_waiting_time": round(self.avg_waiting, 2),
                    "avg_queue_length": round(self.avg_queue, 2),
                    "throughput": self.throughput,
                    "total_departed": self.total_departed,
                    "avg_speed": round(self.avg_speed, 2),
                    "co2_emissions": round(self.co2_total, 1),
                    "congestion_level": congestion_level,
                    "congestion_score": congestion_score,
                    "arrived_total": self.arrived_total,
                },
                "signal": signal,
                "queues": dict(self.queues),
                "approach_vehicles": dict(self.approach_vehicles),
                "vehicles": list(self.vehicles),
                "agent": agent,
                "events": list(self.events[-20:]),
                "last_sample": self.history[-1] if self.history else None,
                "history_length": len(self.history),
            }

    def state_for_api(self) -> dict[str, Any]:
        data = self.snapshot()
        with self.lock:
            data["history"] = list(self.history[-300:])
        return data
