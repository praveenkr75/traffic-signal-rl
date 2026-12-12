from __future__ import annotations

import csv
import io
import subprocess
from datetime import datetime
from statistics import mean
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import MODEL_DIR, MODEL_FILE, SUMO_BINARY, SUMO_HOME
from app.db.database import get_db
from app.db.models import Experiment, ModelCheckpoint, TrainingEpisode
from app.schemas import (
    LoadModelRequest,
    ModeRequest,
    SettingsUpdate,
    SimulationStartRequest,
    TrainingStartRequest,
)
from app.services.experiments import experiment_to_dict
from app.services.registry import hub, settings_store, simulation, training

router = APIRouter(prefix="/api")


def _sumo_version() -> str | None:
    if SUMO_BINARY is None:
        return None
    try:
        output = subprocess.run(
            [SUMO_BINARY, "--version"], capture_output=True, text=True, timeout=10
        ).stdout
        first = output.splitlines()[0].strip()
        return first
    except Exception:
        return None


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        db.execute(Experiment.__table__.select().limit(1))
        database_ok = True
    except Exception:
        database_ok = False
    return {
        "backend": "online",
        "database": "online" if database_ok else "error",
        "sumo_available": SUMO_BINARY is not None,
        "sumo_binary": SUMO_BINARY,
        "sumo_home": SUMO_HOME,
        "sumo_version": _sumo_version(),
        "traci_available": _traci_available(),
        "websocket_clients": len(hub.clients),
        "server_time": datetime.utcnow().isoformat(),
    }


def _traci_available() -> bool:
    try:
        import traci  # noqa: F401

        return True
    except Exception:
        return False


# ---------------------------------------------------------------- simulation
@router.post("/simulation/start")
def start_simulation(request: SimulationStartRequest) -> dict[str, Any]:
    try:
        data = simulation.start(
            density=request.density,
            custom_demand=request.custom_demand,
            seed=request.seed,
            mode=request.mode,
        )
        return {"ok": True, "state": data}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/simulation/pause")
def pause_simulation() -> dict[str, Any]:
    return {"ok": True, "state": simulation.pause()}


@router.post("/simulation/resume")
def resume_simulation() -> dict[str, Any]:
    return {"ok": True, "state": simulation.resume()}


@router.post("/simulation/reset")
def reset_simulation() -> dict[str, Any]:
    try:
        return {"ok": True, "state": simulation.reset()}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/simulation/stop")
def stop_simulation() -> dict[str, Any]:
    return {"ok": True, "state": simulation.stop()}


@router.get("/simulation/state")
def simulation_state() -> dict[str, Any]:
    return simulation.state_for_api()


@router.put("/simulation/mode")
def set_mode(request: ModeRequest) -> dict[str, Any]:
    try:
        return {"ok": True, "state": simulation.set_mode(request.mode)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ------------------------------------------------------------------ training
@router.post("/training/start")
def start_training(request: TrainingStartRequest) -> dict[str, Any]:
    try:
        data = training.start(
            episodes=request.episodes,
            steps_per_episode=request.steps_per_episode,
            density=request.density,
            seed=request.seed,
            learning_rate=request.learning_rate,
        )
        return {"ok": True, "training": data}
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/training/pause")
def pause_training() -> dict[str, Any]:
    return {"ok": True, "training": training.pause()}


@router.post("/training/resume")
def resume_training() -> dict[str, Any]:
    return {"ok": True, "training": training.resume()}


@router.post("/training/stop")
def stop_training() -> dict[str, Any]:
    return {"ok": True, "training": training.stop()}


@router.get("/training/status")
def training_status() -> dict[str, Any]:
    return training.snapshot()


@router.post("/training/save")
def save_model() -> dict[str, Any]:
    try:
        info = training.save_checkpoint("Manual save", mark_best=False)
        simulation.load_active_model()
        return {"ok": True, "checkpoint": info}
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/training/load")
def load_model(request: LoadModelRequest) -> dict[str, Any]:
    try:
        info = training.load_checkpoint(request.checkpoint_id)
        simulation.load_active_model()
        return {"ok": True, "checkpoint": info}
    except RuntimeError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/training/episodes")
def training_episodes(db: Session = Depends(get_db), limit: int = 500) -> dict[str, Any]:
    rows = (
        db.query(TrainingEpisode)
        .order_by(TrainingEpisode.created_at.desc(), TrainingEpisode.id.desc())
        .limit(min(limit, 2000))
        .all()
    )
    return {
        "episodes": [
            {
                "id": row.id,
                "run_id": row.run_id,
                "episode": row.episode,
                "steps": row.steps,
                "epsilon": round(row.epsilon or 0, 4),
                "episode_reward": round(row.episode_reward or 0, 2),
                "avg_reward": round(row.avg_reward or 0, 2),
                "avg_queue": round(row.avg_queue or 0, 2),
                "avg_waiting": round(row.avg_waiting or 0, 2),
                "loss": round(row.loss or 0, 5),
                "created_at": row.created_at.isoformat(),
            }
            for row in reversed(rows)
        ]
    }


@router.get("/models")
def list_models(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.query(ModelCheckpoint).order_by(ModelCheckpoint.created_at.desc()).all()
    return {
        "models": [
            {
                "id": row.id,
                "name": row.name,
                "filename": row.filename,
                "episodes_trained": row.episodes_trained,
                "total_steps": row.total_steps,
                "avg_reward": round(row.avg_reward or 0, 2),
                "is_best": row.is_best,
                "created_at": row.created_at.isoformat(),
                "exists": (MODEL_DIR / row.filename).exists(),
            }
            for row in rows
        ],
        "active_model_exists": MODEL_FILE.exists(),
        "training": training.snapshot(),
    }


# --------------------------------------------------------------- experiments
@router.get("/experiments")
def list_experiments(db: Session = Depends(get_db), limit: int = 200) -> dict[str, Any]:
    rows = (
        db.query(Experiment)
        .order_by(Experiment.created_at.desc(), Experiment.id.desc())
        .limit(min(limit, 500))
        .all()
    )
    return {"experiments": [experiment_to_dict(row) for row in rows]}


@router.get("/experiments/compare")
def compare_experiments(ids: str = Query(...), db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        parsed = [int(value) for value in ids.split(",") if value.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ids must be comma-separated integers") from exc
    rows = db.query(Experiment).filter(Experiment.id.in_(parsed)).all()
    return {"experiments": [experiment_to_dict(row) for row in rows]}


@router.get("/experiments/{experiment_id}")
def get_experiment(experiment_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.get(Experiment, experiment_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return {"experiment": experiment_to_dict(row)}


@router.delete("/experiments/{experiment_id}")
def delete_experiment(experiment_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    row = db.get(Experiment, experiment_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Experiment not found")
    db.delete(row)
    db.commit()
    return {"ok": True}


# ----------------------------------------------------------------- analytics
def _mode_stats(rows: list[Experiment]) -> dict[str, Any]:
    def average(attribute: str) -> float | None:
        values = [getattr(row, attribute) for row in rows if getattr(row, attribute) is not None]
        return round(mean(values), 2) if values else None

    return {
        "experiments": len(rows),
        "avg_waiting_time": average("avg_waiting_time"),
        "avg_queue_length": average("avg_queue_length"),
        "avg_travel_time": average("avg_travel_time"),
        "throughput": average("throughput"),
        "co2_emissions": average("co2_emissions"),
        "avg_speed": average("avg_speed"),
    }


@router.get("/analytics/summary")
def analytics_summary(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = (
        db.query(Experiment)
        .filter(Experiment.status == "completed")
        .order_by(Experiment.created_at.desc())
        .all()
    )
    fixed = [row for row in rows if row.control_mode == "fixed"]
    rl = [row for row in rows if row.control_mode == "rl"]
    fixed_stats = _mode_stats(fixed)
    rl_stats = _mode_stats(rl)
    improvement: dict[str, float] | None = None
    if fixed and rl:
        def delta(key: str, lower_is_better: bool = True) -> float | None:
            base = fixed_stats.get(key)
            optimized = rl_stats.get(key)
            if not base or optimized is None:
                return None
            change = (base - optimized) / base * 100 if lower_is_better else (optimized - base) / base * 100
            return round(change, 2)

        improvement = {
            "avg_waiting_time": delta("avg_waiting_time", True),
            "avg_queue_length": delta("avg_queue_length", True),
            "avg_travel_time": delta("avg_travel_time", True),
            "throughput": delta("throughput", False),
            "co2_emissions": delta("co2_emissions", True),
        }

    training_rows = (
        db.query(TrainingEpisode).order_by(TrainingEpisode.created_at.desc()).limit(400).all()
    )
    rewards = [
        {"episode": row.episode, "reward": round(row.episode_reward, 2), "avg_reward": round(row.avg_reward, 2), "epsilon": round(row.epsilon, 3), "t": row.created_at.isoformat()}
        for row in reversed(training_rows)
    ]
    compared = bool(fixed and rl)
    return {
        "fixed": fixed_stats,
        "rl": rl_stats,
        "improvement": improvement,
        "compared": compared,
        "note": (
            "Improvement percentages use saved experiments only."
            if compared
            else "Run at least one FIXED-TIME experiment and one RL experiment to compare. No improvement values are shown until then."
        ),
        "recent_experiments": [experiment_to_dict(row) for row in rows[:10]],
        "training_rewards": rewards,
    }


@router.get("/analytics/report")
def analytics_report(format: str = Query(default="json"), db: Session = Depends(get_db)):
    rows = db.query(Experiment).filter(Experiment.status == "completed").order_by(Experiment.id).all()
    experiments = [experiment_to_dict(row) for row in rows]
    fixed = [row for row in rows if row.control_mode == "fixed"]
    rl = [row for row in rows if row.control_mode == "rl"]
    report = {
        "project": "Traffic Signal Optimization Using Reinforcement Learning",
        "generated_at": datetime.utcnow().isoformat(),
        "fixed_time": _mode_stats(fixed),
        "reinforcement_learning": _mode_stats(rl),
        "experiments": experiments,
        "note": "Values are recorded from actual SUMO runs. Missing travel time means no completed trips were recorded.",
    }
    if format == "csv":
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            [
                "experiment_id",
                "created_at",
                "density",
                "control_mode",
                "total_vehicles",
                "avg_waiting_time_s",
                "avg_queue_length_veh",
                "avg_travel_time_s",
                "throughput",
                "co2_g",
                "congestion",
                "duration_s",
            ]
        )
        for item in experiments:
            writer.writerow(
                [
                    item["id"],
                    item["created_at"],
                    item["density"],
                    item["control_mode"],
                    item["total_vehicles"],
                    item["avg_waiting_time"],
                    item["avg_queue_length"],
                    item["avg_travel_time"] if item["avg_travel_time"] is not None else "",
                    item["throughput"],
                    item["co2_emissions"],
                    item["congestion_level"],
                    item["duration_seconds"],
                ]
            )
        buffer.seek(0)
        return StreamingResponse(
            iter([buffer.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=traffic_rl_experiments.csv"},
        )
    return report


# ------------------------------------------------------------------ settings
@router.get("/settings")
def get_settings() -> dict[str, Any]:
    return {"settings": settings_store.get()}


@router.put("/settings")
def update_settings(payload: SettingsUpdate) -> dict[str, Any]:
    return {"settings": settings_store.update(payload.data)}


@router.post("/settings/reset")
def reset_settings() -> dict[str, Any]:
    return {"settings": settings_store.reset()}
