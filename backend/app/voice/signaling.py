import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import VoiceSession
from app.state_machine import InterviewState

EPHEMERAL_KEY_TTL_SECONDS = 600

DEFAULT_STUN = [{"urls": "stun:stun.l.google.com:19302"}]


def build_realtime_session_config(
    persona: dict,
    preset: dict,
    turn_taking_mode: str = "ptt",
    vad_config: dict | None = None,
) -> dict:
    """GA Realtime session config, attached to a client secret."""
    instructions = persona.get("system_prompt_template", "")

    if turn_taking_mode == "vad":
        turn_detection = {
            "type": "server_vad",
            "create_response": True,
            "interrupt_response": True,
            "threshold": vad_config.get("threshold", 0.5) if vad_config else 0.5,
            "prefix_padding_ms": 300,
            "silence_duration_ms": (
                vad_config.get("silence_duration_ms", 1500) if vad_config else 1500
            ),
        }
    else:
        # ptt/manual: client triggers each response explicitly.
        turn_detection = None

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

    return {
        "type": "realtime",
        "model": settings.realtime_model,
        "instructions": instructions,
        "tools": tools,
        "parallel_tool_calls": False,
        "audio": {
            "input": {
                "turn_detection": turn_detection,
                "transcription": {"model": settings.realtime_whisper_model},
            },
            "output": {"voice": persona.get("voice_id", "alloy")},
        },
    }


def _extract_ephemeral_key(data: dict) -> str:
    return data.get("client_secret", {}).get("value", "") or data.get("value", "")


async def _mint_client_secret(session_config: dict) -> dict:
    """POST /v1/realtime/client_secrets (GA). Returns {ephemeral_key, realtime_session_id}."""
    payload = {
        "expires_after": {
            "anchor": "created_at",
            "seconds": EPHEMERAL_KEY_TTL_SECONDS,
        },
        "session": session_config,
    }
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{settings.realtime_base_url}/client_secrets",
            json=payload,
            headers={"Authorization": f"Bearer {settings.openai_api_key}"},
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()

    return {
        "ephemeral_key": _extract_ephemeral_key(data),
        "realtime_session_id": data.get("session", {}).get("id", ""),
    }


async def create_realtime_session(
    db: AsyncSession,
    persona: dict,
    preset: dict,
    turn_taking_mode: str = "ptt",
    vad_config: dict | None = None,
) -> dict:
    """Mint a GA client secret (VOICE-001).

    Returns: { ephemeral_key, realtime_session_id, ice_servers, realtime_config }
    """
    session_config = build_realtime_session_config(persona, preset, turn_taking_mode, vad_config)
    minted = await _mint_client_secret(session_config)

    return {
        **minted,
        # GA responses don't include ICE servers; browsers fall back to default STUN.
        "ice_servers": DEFAULT_STUN,
        "realtime_config": session_config,
    }


async def create_new_token(realtime_config: dict | None) -> str:
    """Mint a fresh client secret for reconnection (STATE-002).

    GA has no token-refresh per session; reconnecting means minting a new
    client secret from the session's stored config.
    """
    if not realtime_config:
        raise ValueError("No realtime_config stored for this session")
    return (await _mint_client_secret(realtime_config))["ephemeral_key"]


async def create_voice_session(
    db: AsyncSession,
    persona_id: str,
    preset_id: str,
    session_mode: str = "exam",
    turn_taking_mode: str = "ptt",
    persona: dict | None = None,
    preset: dict | None = None,
) -> tuple[VoiceSession, str]:
    """Create a voice_sessions row + GA client secret."""
    persona = persona or {}
    preset = preset or {}

    realtime = await create_realtime_session(db, persona, preset, turn_taking_mode)

    session = VoiceSession(
        current_state=InterviewState.LOBBY.value,
        realtime_session_id=realtime["realtime_session_id"],
        realtime_config=realtime["realtime_config"],
        persona_id=persona_id,
        preset_id=preset_id,
        session_mode=session_mode,
        turn_taking_mode=turn_taking_mode,
        state_context={
            "ice_servers": realtime["ice_servers"],
        },
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session, realtime["ephemeral_key"]
