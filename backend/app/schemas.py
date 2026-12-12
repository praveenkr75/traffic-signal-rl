from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class SimulationStartRequest(BaseModel):
    density: Literal["low", "medium", "high"] = "medium"
    custom_demand: dict[str, int] | None = None
    seed: int = 42
    mode: Literal["fixed", "rl"] | None = None


class ModeRequest(BaseModel):
    mode: Literal["fixed", "rl"]


class TrainingStartRequest(BaseModel):
    episodes: int = Field(default=20, ge=1, le=500)
    steps_per_episode: int = Field(default=120, ge=10, le=2000)
    density: Literal["low", "medium", "high"] = "medium"
    seed: int = 7
    learning_rate: float | None = Field(default=None, gt=0, le=0.1)


class LoadModelRequest(BaseModel):
    checkpoint_id: int | None = None


class SettingsUpdate(BaseModel):
    data: dict[str, Any]
