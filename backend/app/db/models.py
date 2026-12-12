from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.db.database import Base


class Experiment(Base):
    __tablename__ = "experiments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    density = Column(String(32), default="medium")
    control_mode = Column(String(16), default="fixed")  # fixed | rl
    status = Column(String(24), default="running")  # running | completed | failed
    total_vehicles = Column(Integer, default=0)
    avg_waiting_time = Column(Float, default=0.0)
    avg_queue_length = Column(Float, default=0.0)
    avg_travel_time = Column(Float, nullable=True)
    throughput = Column(Integer, default=0)
    co2_emissions = Column(Float, default=0.0)
    avg_speed = Column(Float, default=0.0)
    congestion_level = Column(String(24), default="low")
    duration_seconds = Column(Float, default=0.0)
    demand_json = Column(Text, default="{}")
    notes = Column(Text, default="")

    metrics = relationship("PerformanceMetric", back_populates="experiment", cascade="all, delete-orphan")


class SimulationConfig(Base):
    __tablename__ = "simulation_configs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    density = Column(String(32), default="medium")
    demand_json = Column(Text, default="{}")
    step_length = Column(Float, default=0.1)
    seed = Column(Integer, default=42)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class PerformanceMetric(Base):
    __tablename__ = "performance_metrics"

    id = Column(Integer, primary_key=True, index=True)
    experiment_id = Column(Integer, ForeignKey("experiments.id"), nullable=False)
    name = Column(String(80), nullable=False)
    value = Column(Float, default=0.0)
    unit = Column(String(24), default="")
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    experiment = relationship("Experiment", back_populates="metrics")


class TrainingEpisode(Base):
    __tablename__ = "training_episodes"

    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(String(64), index=True, nullable=False)
    episode = Column(Integer, nullable=False)
    steps = Column(Integer, default=0)
    epsilon = Column(Float, default=1.0)
    episode_reward = Column(Float, default=0.0)
    avg_reward = Column(Float, default=0.0)
    avg_queue = Column(Float, default=0.0)
    avg_waiting = Column(Float, default=0.0)
    loss = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ModelCheckpoint(Base):
    __tablename__ = "model_checkpoints"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    filename = Column(String(255), nullable=False)
    episodes_trained = Column(Integer, default=0)
    total_steps = Column(Integer, default=0)
    avg_reward = Column(Float, default=0.0)
    is_best = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(80), primary_key=True)
    value = Column(Text, default="{}")
