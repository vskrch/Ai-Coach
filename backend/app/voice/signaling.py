import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import VoiceSession
from app.state_machine import InterviewState


async def create_realtime_session(
    db: AsyncSession,
    persona: dict,
    preset: dict,
    turn_taking_mode: str = "ptt",
    vad_config: dict | None = None,
) -> dict:
    """Call OpenAI Realtime API to create a session and get ephemeral token (VOICE-001).

    Returns: { ephemeral_key, realtime_session_id, ice_servers }
    """
    instructions = persona.get("system_prompt_template", "")

    turn_detection = {"type": "none"} if turn_taking_mode == "ptt" else {
        "type": "server_vad",
        "threshold": vad_config.get("threshold", 0.5) if vad_config else 0.5,
        "prefix_padding_ms": 300,
        "silence_duration_ms": vad_config.get("silence_duration_ms", 1500) if vad_config else 1500,
    }

    tools = [
        {
            "type": "function",
            "name": "submit_answer",
            "description": "Called when the candidate has finished answering",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "request_hint",
            "description": "Candidate requests a hint",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "end_session",
            "description": "End the interview session",
            "parameters": {"type": "object", "properties": {}},
        },
    ]

    payload = {
        "model": settings.realtime_model,
        "voice": persona.get("voice_id", "alloy"),
        "instructions": instructions,
        "tools": tools,
        "input_audio_transcription": {"model": settings.realtime_whisper_model},
        "turn_detection": turn_detection,
    }

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{settings.realtime_base_url}/sessions",
            json=payload,
            headers={
                "Authorization": f"Bearer {settings.openai_api_key}",
                "OpenAI-Beta": "realtime=v1",
            },
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()

    ephemeral_key = data.get("client_secret", {}).get("value", "")
    realtime_session_id = data.get("id", "")
    ice_servers = data.get("ice_servers", [{"urls": "stun:stun.l.google.com:19302"}])

    return {
        "ephemeral_key": ephemeral_key,
        "realtime_session_id": realtime_session_id,
        "ice_servers": ice_servers,
    }


async def create_new_token(realtime_session_id: str) -> str:
    """Get a new ephemeral token for reconnection (STATE-002)."""
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{settings.realtime_base_url}/sessions/{realtime_session_id}/tokens",
            headers={
                "Authorization": f"Bearer {settings.openai_api_key}",
                "OpenAI-Beta": "realtime=v1",
            },
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
    return data.get("client_secret", {}).get("value", "")


async def create_voice_session(
    db: AsyncSession,
    persona_id: str,
    preset_id: str,
    session_mode: str = "exam",
    turn_taking_mode: str = "ptt",
    persona: dict | None = None,
    preset: dict | None = None,
) -> VoiceSession:
    """Create a voice_sessions row + Realtime API session."""
    persona = persona or {}
    preset = preset or {}

    realtime = await create_realtime_session(
        db, persona, preset, turn_taking_mode
    )

    session = VoiceSession(
        current_state=InterviewState.LOBBY.value,
        realtime_session_id=realtime["realtime_session_id"],
        persona_id=persona_id,
        preset_id=preset_id,
        session_mode=session_mode,
        turn_taking_mode=turn_taking_mode,
        state_context={
            "ephemeral_key": realtime["ephemeral_key"],
            "ice_servers": realtime["ice_servers"],
        },
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session
