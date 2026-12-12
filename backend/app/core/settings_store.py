from __future__ import annotations

import copy
import json
import threading
from typing import Any

from app.core.config import SETTINGS_FILE

DEFAULT_SETTINGS: dict[str, Any] = {
    "tags": "live",
    "density": "medium",
    "custom_demand": None,
    "safety": {
        "min_green": 10.0,
        "max_green": 45.0,
        "yellow_time": 4.0,
        "all_red_time": 2.0,
        "decision_interval": 5.0,
    },
    "reward": {
        "queue_weight": 0.6,
        "wait_weight": 0.15,
        "switch_penalty": 3.0,
    },
    "congestion": {
        "moderate": 5,
        "high": 10,
        "severe": 18,
    },
    "rl": {
        "gamma": 0.95,
        "learning_rate": 0.001,
        "batch_size": 64,
        "replay_size": 50000,
        "target_update": 250,
        "epsilon_start": 1.0,
        "epsilon_end": 0.05,
        "epsilon_decay": 0.97,
    },
}


def _deep_merge(base: dict, override: dict) -> dict:
    result = copy.deepcopy(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = _deep_merge(result[key], value)
        else:
            result[key] = value
    return result


class SettingsStore:
    """Thread-safe runtime settings with JSON persistence."""

    def __init__(self, path=SETTINGS_FILE) -> None:
        self.path = path
        self._lock = threading.RLock()
        self._data = copy.deepcopy(DEFAULT_SETTINGS)
        self._load()

    def _load(self) -> None:
        if self.path.exists():
            try:
                stored = json.loads(self.path.read_text(encoding="utf-8"))
                self._data = _deep_merge(DEFAULT_SETTINGS, stored)
            except (OSError, json.JSONDecodeError):
                self._data = copy.deepcopy(DEFAULT_SETTINGS)

    def _persist(self) -> None:
        try:
            self.path.write_text(json.dumps(self._data, indent=2), encoding="utf-8")
        except OSError:
            pass

    def get(self) -> dict[str, Any]:
        with self._lock:
            return copy.deepcopy(self._data)

    def get_section(self, name: str) -> dict[str, Any]:
        with self._lock:
            return copy.deepcopy(self._data.get(name, {}))

    def update(self, patch: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._data = _deep_merge(self._data, patch)
            self._persist()
            return copy.deepcopy(self._data)

    def reset(self) -> dict[str, Any]:
        with self._lock:
            self._data = copy.deepcopy(DEFAULT_SETTINGS)
            self._persist()
            return copy.deepcopy(self._data)
