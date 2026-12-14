from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

from urllib.parse import urlsplit

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import FileResponse, Response

from app.api.routes import router
from app.core.config import BASE_DIR, CORS_ORIGINS, SUMO_BINARY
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

class CorsMiddleware:
    """Allow same-origin and listed origins for HTTP; never reject websockets.

    The dashboard is served from this same app, so the browser sends an Origin
    header equal to this server's own host. Starlette's CORSMiddleware rejects
    untrusted origins on websocket scopes with 403, which broke /ws here.
    """

    def __init__(self, app, allowed_origins: list[str]) -> None:
        self.app = app
        self.allowed = set(allowed_origins)

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        origin = headers.get("origin")
        host = headers.get("host")
        same_origin = bool(origin and host and urlsplit(origin).netloc == host)
        if not origin or not (same_origin or origin in self.allowed):
            await self.app(scope, receive, send)
            return

        allow_headers = {
            "access-control-allow-origin": origin,
            "access-control-allow-credentials": "true",
            "vary": "Origin",
        }

        if scope["method"] == "OPTIONS":
            response = Response(status_code=204)
            for key, value in allow_headers.items():
                response.headers[key] = value
            response.headers["access-control-allow-methods"] = "*"
            response.headers["access-control-allow-headers"] = "*"
            await response(scope, receive, send)
            return

        async def send_with_cors(message):
            if message["type"] == "http.response.start":
                target = MutableHeaders(scope=message)
                for key, value in allow_headers.items():
                    target[key] = value
            await send(message)

        await self.app(scope, receive, send_with_cors)


app.add_middleware(CorsMiddleware, allowed_origins=CORS_ORIGINS)

app.include_router(router)


@app.get("/", include_in_schema=False)
def root():
    index = FRONTEND_DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return {
        "name": "Traffic Signal Optimization API",
        "docs": "/docs",
        "sumo_available": SUMO_BINARY is not None,
    }


FRONTEND_DIST = Path(
    os.getenv("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist"))
).resolve()


class SpaStaticFiles(StaticFiles):
    """Serve the built dashboard and fall back to index.html for client routes."""

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


if FRONTEND_DIST.is_dir():
    dashboard_app = SpaStaticFiles(directory=FRONTEND_DIST, html=True)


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


# Mount last: a mount at "/" also matches /ws, so it must come after the routes.
if FRONTEND_DIST.is_dir():
    app.mount("/", dashboard_app, name="dashboard")
