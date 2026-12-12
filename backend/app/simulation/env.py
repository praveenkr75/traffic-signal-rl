from __future__ import annotations

import tempfile
import uuid
from pathlib import Path
from typing import Any

import traci

from app.core.config import ROUTES_FILE, SIM_DIR, SUMO_BINARY, SUMO_CONFIG
from app.simulation.demand import write_routes
from app.simulation.signal_controller import SignalController
from app.simulation.state import build_observation, get_avg_waiting, get_queues


class TrafficEnv:
    """A real SUMO + TraCI environment used by the DQN training loop."""

    def __init__(self, density: str = "medium", seed: int = 7, settings: dict[str, Any] | None = None) -> None:
        self.density = density
        self.seed = seed
        self.settings = settings or {}
        self.step_length = 1.0
        safety = self.settings.get("safety", {})
        self.decision_seconds = float(safety.get("decision_interval", 5.0))
        self.decision_steps = max(1, int(round(self.decision_seconds / self.step_length)))
        self.reward_settings = self.settings.get("reward", {})
        self.label = f"train-{uuid.uuid4().hex[:10]}"
        self.conn = None
        self.controller: SignalController | None = None
        self.temp_dir: Path | None = None
        self.steps = 0

    def reset(self) -> list[float]:
        self.close()
        if SUMO_BINARY is None:
            raise RuntimeError("SUMO is not installed or SUMO_BINARY is not configured.")
        write_routes(ROUTES_FILE, self.density)
        self.temp_dir = Path(tempfile.mkdtemp(prefix="sumo_train_"))
        cmd = [
            SUMO_BINARY,
            "-c",
            str(SUMO_CONFIG),
            "--step-length",
            str(self.step_length),
            "--seed",
            str(self.seed),
            "--no-step-log",
            "true",
            "--no-warnings",
            "true",
            "--duration-log.disable",
            "true",
            "--tripinfo-output",
            str(self.temp_dir / "tripinfo.xml"),
            "--summary-output",
            str(self.temp_dir / "summary.xml"),
        ]
        traci.start(cmd, label=self.label)
        self.conn = traci.getConnection(self.label)
        self.controller = SignalController(self.settings.get("safety", {}))
        self.controller.reset(self.conn, 0)
        self.steps = 0
        for _ in range(2):
            self.conn.simulationStep()
            self.controller.tick(self.conn, self.step_length)
        return build_observation(self.conn, self.controller.observing_phase)

    def step(self, action: int) -> tuple[list[float], float, bool, dict[str, Any]]:
        if self.conn is None or self.controller is None:
            raise RuntimeError("Environment is not started.")
        switched = False
        if action in (0, 1):
            switched = self.controller.request_phase(action, self.conn)

        for _ in range(self.decision_steps):
            self.conn.simulationStep()
            self.controller.tick(self.conn, self.step_length)
            self.steps += 1

        queues = get_queues(self.conn)
        avg_waiting = get_avg_waiting(self.conn)
        total_queue = float(sum(queues.values()))
        queue_weight = float(self.reward_settings.get("queue_weight", 0.6))
        wait_weight = float(self.reward_settings.get("wait_weight", 0.15))
        switch_penalty = float(self.reward_settings.get("switch_penalty", 3.0))

        reward = -(queue_weight * total_queue + wait_weight * avg_waiting) * self.decision_seconds
        if switched:
            reward -= switch_penalty

        state = build_observation(self.conn, self.controller.observing_phase)
        info = {
            "queue": total_queue,
            "avg_waiting": avg_waiting,
            "switched": switched,
            "phase": self.controller.phase,
            "stage": self.controller.stage,
            "sim_time": float(self.conn.simulation.getTime()),
        }
        return state, float(reward), False, info

    def close(self) -> None:
        if self.conn is not None:
            try:
                self.conn.close()
            except Exception:
                pass
            self.conn = None
        if self.temp_dir is not None:
            try:
                for child in self.temp_dir.iterdir():
                    child.unlink(missing_ok=True)
                self.temp_dir.rmdir()
            except OSError:
                pass
            self.temp_dir = None
