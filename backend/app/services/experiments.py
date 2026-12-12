from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from app.db.models import Experiment, PerformanceMetric


def create_experiment(
    db,
    density: str,
    control_mode: str,
    demand: dict[str, int] | None,
    name: str | None = None,
) -> Experiment:
    experiment = Experiment(
        name=name or f"{density.title()} demand · {control_mode.upper()}",
        density=density,
        control_mode=control_mode,
        status="running",
        demand_json=json.dumps(demand or {}),
    )
    db.add(experiment)
    db.commit()
    db.refresh(experiment)
    return experiment


def finalize_experiment(db, experiment_id: int, metrics: dict[str, Any]) -> dict[str, Any] | None:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        return None
    experiment.status = metrics.get("status", "completed")
    experiment.completed_at = datetime.utcnow()
    experiment.total_vehicles = int(metrics.get("total_vehicles", 0))
    experiment.avg_waiting_time = float(metrics.get("avg_waiting_time", 0.0))
    experiment.avg_queue_length = float(metrics.get("avg_queue_length", 0.0))
    travel = metrics.get("avg_travel_time")
    experiment.avg_travel_time = float(travel) if travel is not None else None
    experiment.throughput = int(metrics.get("throughput", 0))
    experiment.co2_emissions = float(metrics.get("co2_emissions", 0.0))
    experiment.avg_speed = float(metrics.get("avg_speed", 0.0))
    experiment.congestion_level = str(metrics.get("congestion_level", "low"))
    experiment.duration_seconds = float(metrics.get("duration_seconds", 0.0))
    if metrics.get("notes"):
        experiment.notes = str(metrics["notes"])

    for name, unit in (
        ("avg_waiting_time", "s"),
        ("avg_queue_length", "vehicles"),
        ("avg_travel_time", "s"),
        ("throughput", "vehicles"),
        ("co2_emissions", "g"),
    ):
        value = metrics.get(name)
        if value is not None:
            db.add(
                PerformanceMetric(
                    experiment_id=experiment.id,
                    name=name,
                    value=float(value),
                    unit=unit,
                )
            )
    db.commit()
    db.refresh(experiment)
    return experiment_to_dict(experiment)


def experiment_to_dict(experiment: Experiment) -> dict[str, Any]:
    return {
        "id": experiment.id,
        "name": experiment.name,
        "created_at": experiment.created_at.isoformat() if experiment.created_at else None,
        "completed_at": experiment.completed_at.isoformat() if experiment.completed_at else None,
        "density": experiment.density,
        "control_mode": experiment.control_mode,
        "status": experiment.status,
        "total_vehicles": experiment.total_vehicles,
        "avg_waiting_time": round(experiment.avg_waiting_time or 0.0, 2),
        "avg_queue_length": round(experiment.avg_queue_length or 0.0, 2),
        "avg_travel_time": round(experiment.avg_travel_time, 2) if experiment.avg_travel_time is not None else None,
        "throughput": experiment.throughput,
        "co2_emissions": round(experiment.co2_emissions or 0.0, 2),
        "avg_speed": round(experiment.avg_speed or 0.0, 2),
        "congestion_level": experiment.congestion_level,
        "duration_seconds": round(experiment.duration_seconds or 0.0, 1),
        "demand": json.loads(experiment.demand_json or "{}"),
        "notes": experiment.notes or "",
    }
