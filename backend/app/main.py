from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.auth import ApiKeyMiddleware
from app.config import settings
from app.routers import personas, presets, transcript, voice


@asynccontextmanager
async def lifespan(app: FastAPI):
    from app.db import async_session
    from app.voice.personas import seed_default_personas

    async with async_session() as db:
        await seed_default_personas(db)
    yield


app = FastAPI(
    title="AI Interview Coach",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:8000",
        "app://.",
        # Packaged Electron loads via file://, which sends Origin: null.
        "null",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(ApiKeyMiddleware)

app.include_router(voice.router)
app.include_router(transcript.router)
app.include_router(presets.router)
app.include_router(personas.router)


@app.get("/health")
async def health():
    return {"status": "ok", "version": settings.realtime_model}


# Serve the built frontend (baked into the container at ./static) so the app
# works in a browser too, not just Electron.
_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
if _STATIC_DIR.is_dir():
    # Hashed assets are immutable (new deploy = new filename); index.html must
    # revalidate or users keep a stale bundle after deploys.
    app.mount(
        "/assets",
        StaticFiles(directory=_STATIC_DIR / "assets", max_age=31536000),
        name="assets",
    )

    @app.get("/")
    async def serve_index():
        return FileResponse(
            _STATIC_DIR / "index.html",
            headers={"Cache-Control": "no-cache"},
        )
