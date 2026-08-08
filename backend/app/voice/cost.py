from app.config import settings


def calculate_estimate(duration_minutes: int) -> dict:
    """Estimate cost for a session (VOICE-005)."""
    per_minute = settings.cost_per_minute_blended
    total = duration_minutes * per_minute
    return {
        "min_cost": round(total * 0.8, 2),
        "max_cost": round(total * 1.2, 2),
        "per_minute": per_minute,
    }


def record_cost(
    session_id: str,
    tokens_in: int = 0,
    tokens_out: int = 0,
    audio_duration_seconds: float = 0.0,
    transport: str = "realtime_api",
) -> dict:
    """Build a model_calls ledger row for a Realtime API response.done event."""
    if transport == "realtime_api":
        cost = (audio_duration_seconds / 60.0) * settings.cost_per_minute_blended
    else:
        cost = (tokens_in + tokens_out) * 0.00001

    return {
        "session_id": session_id,
        "task_type": "voice_conversation",
        "model_alias": "ipc-voice",
        "provider_model": settings.realtime_model,
        "tokens_in": tokens_in,
        "tokens_out": tokens_out,
        "latency_ms": 0,
        "cost_usd": round(cost, 6),
        "transport": transport,
        "audio_duration_seconds": audio_duration_seconds,
    }
