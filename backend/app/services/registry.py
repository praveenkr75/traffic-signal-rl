from __future__ import annotations

from app.core.settings_store import SettingsStore
from app.db.database import SessionLocal
from app.rl.trainer import TrainingManager
from app.services.ws import WebSocketHub
from app.simulation.manager import SimulationManager

settings_store = SettingsStore()
hub = WebSocketHub()
simulation = SimulationManager(settings_store, hub, SessionLocal)
training = TrainingManager(settings_store, hub, SessionLocal)
