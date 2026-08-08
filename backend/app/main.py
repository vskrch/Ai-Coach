from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
