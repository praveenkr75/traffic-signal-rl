from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
SIM_DIR = BASE_DIR / "sim"
MODEL_DIR = BASE_DIR / "models"
for _directory in (DATA_DIR, SIM_DIR, MODEL_DIR):
    _directory.mkdir(parents=True, exist_ok=True)

SUMO_HOME = os.getenv("SUMO_HOME", r"C:\Program Files (x86)\SUMO")
if SUMO_HOME and (Path(SUMO_HOME) / "tools").exists():
    tools_path = str(Path(SUMO_HOME) / "tools")
    if tools_path not in sys.path:
        sys.path.append(tools_path)


def find_sumo_binary() -> str | None:
    env_value = os.getenv("SUMO_BINARY")
    if env_value and Path(env_value).exists():
        return env_value
    if SUMO_HOME:
        candidate = Path(SUMO_HOME) / "bin" / "sumo.exe"
        if not candidate.exists():
            candidate = Path(SUMO_HOME) / "bin" / "sumo"
        if candidate.exists():
            return str(candidate)
    return shutil.which("sumo")


def find_sumo_gui_binary() -> str | None:
    if SUMO_HOME:
        candidate = Path(SUMO_HOME) / "bin" / "sumo-gui.exe"
        if not candidate.exists():
            candidate = Path(SUMO_HOME) / "bin" / "sumo-gui"
        if candidate.exists():
            return str(candidate)
    return shutil.which("sumo-gui")


SUMO_BINARY = find_sumo_binary()
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(DATA_DIR / 'traffic.db').as_posix()}")
TLS_ID = "tl0"
NET_FILE = SIM_DIR / "net.net.xml"
ROUTES_FILE = SIM_DIR / "routes.rou.xml"
SUMO_CONFIG = SIM_DIR / "network.sumocfg"
TRIPINFO_FILE = SIM_DIR / "tripinfo.xml"
SETTINGS_FILE = DATA_DIR / "settings.json"
MODEL_FILE = MODEL_DIR / "dqn_traffic.pt"
MODEL_META_FILE = MODEL_DIR / "dqn_traffic.json"
SIM_STEP_LENGTH = 0.1
TRAINING_STEP_LENGTH = 1.0
CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
