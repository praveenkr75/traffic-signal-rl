from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import CORS_ORIGINS, SUMO_BINARY
from app.db.database import init_db
from app.services.registry import hub, simulation, training


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    hub.set_loop(asyncio.get_running_loop())
    yield


app = FastAPI(
    title="Traffic Signal Optimization API",
    description="DQN-based traffic signal control with SUMO and TraCI.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/")
def root() -> dict:
    return {
        "name": "Traffic Signal Optimization API",
        "docs": "/docs",
        "sumo_available": SUMO_BINARY is not None,
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await hub.connect(websocket)
    await hub.send(websocket, {"type": "state", "data": simulation.snapshot()})
    await hub.send(websocket, {"type": "training", "data": training.snapshot()})
    try:
        while True:
            message = await websocket.receive_text()
            if message == "ping":
                await hub.send(websocket, {"type": "pong"})
    except WebSocketDisconnect:
        hub.disconnect(websocket)
    except Exception:
        hub.disconnect(websocket)
