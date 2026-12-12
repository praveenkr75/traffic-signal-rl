from __future__ import annotations

from typing import Any

from app.core.config import TLS_ID

NS_GREEN = "gGGGgGGGrrrrrrrr"
NS_YELLOW = "yyyyyyyyrrrrrrrr"
EW_GREEN = "rrrrrrrrgGGGgGGG"
EW_YELLOW = "rrrrrrrryyyyyyyy"
ALL_RED = "rrrrrrrrrrrrrrrr"


class SignalController:
    """Safety-first signal controller used by the DQN.

    Green phases are mutually exclusive, and every change passes through a
    yellow interval and an all-red clearance interval. Minimum green time is
    always enforced and maximum green time is never exceeded.
    """

    def __init__(self, safety: dict[str, Any]) -> None:
        self.min_green = float(safety.get("min_green", 10.0))
        self.max_green = float(safety.get("max_green", 45.0))
        self.yellow_time = float(safety.get("yellow_time", 4.0))
        self.all_red_time = float(safety.get("all_red_time", 2.0))
        self.phase = 0
        self.target_phase = 0
        self.stage = "green"
        self.timer = self.max_green
        self.green_elapsed = 0.0
        self.switch_count = 0

    def reset(self, conn, start_phase: int = 0) -> None:
        self.phase = start_phase
        self.target_phase = start_phase
        self.stage = "allred"
        self.timer = self.all_red_time
        self.green_elapsed = 0.0
        conn.trafficlight.setRedYellowGreenState(TLS_ID, ALL_RED)

    def state_string(self) -> str:
        if self.stage == "yellow":
            return NS_YELLOW if self.phase == 0 else EW_YELLOW
        if self.stage == "allred":
            return ALL_RED
        return NS_GREEN if self.phase == 0 else EW_GREEN

    def request_phase(self, target: int, conn) -> bool:
        """Start a safe transition to the requested green phase."""
        if target not in (0, 1) or target == self.phase:
            return False
        if self.stage != "green" or self.green_elapsed < self.min_green:
            return False
        self.target_phase = target
        self.stage = "yellow"
        self.timer = self.yellow_time
        conn.trafficlight.setRedYellowGreenState(TLS_ID, self.state_string())
        self.switch_count += 1
        return True

    def tick(self, conn, dt: float) -> None:
        if self.stage == "green":
            self.green_elapsed += dt
            self.timer = max(0.0, self.max_green - self.green_elapsed)
            if self.green_elapsed >= self.max_green:
                self.request_phase(1 - self.phase, conn)
            return

        self.timer -= dt
        if self.stage == "yellow":
            if self.timer <= 0:
                self.stage = "allred"
                self.timer = self.all_red_time
                conn.trafficlight.setRedYellowGreenState(TLS_ID, ALL_RED)
            return

        if self.stage == "allred" and self.timer <= 0:
            self.phase = self.target_phase
            self.stage = "green"
            self.green_elapsed = 0.0
            self.timer = self.max_green
            conn.trafficlight.setRedYellowGreenState(TLS_ID, self.state_string())

    @property
    def remaining(self) -> float:
        return self.timer

    @property
    def observing_phase(self) -> int:
        return self.phase
