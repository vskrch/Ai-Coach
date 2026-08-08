import asyncio
import json
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse

from app.auth import verify_api_key, verify_sse_capability
from app.config import settings
from app.db import get_db
from app.models import VoiceSession
from app.sse_broker import broker
from app.state_machine import InvalidTransition, handle_event

router = APIRouter(prefix="/api/v2/voice", tags=["voice"])


class SessionCreateRequest(BaseModel):
    persona_id: UUID
    preset_id: UUID
    session_mode: str = "exam"
    turn_taking_mode: str = "ptt"


class StateTransitionRequest(BaseModel):
    session_id: str
    event: str
    context: dict = {}
    timestamp_ms: int = 0


@router.post("/session/create")
async def create_session(
    req: SessionCreateRequest,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """VOICE-001: Create voice session + Realtime API session."""
    from app.voice.personas import get_persona
    from app.voice.presets import get_preset
    from app.voice.signaling import create_voice_session

    persona = await get_persona(db, req.persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Persona not found")

    preset = await get_preset(db, req.preset_id)
    if not preset:
        raise HTTPException(status_code=404, detail="Preset not found")

    if req.session_mode == "practice":
        # Browser-voice practice: no OpenAI spend, no ephemeral key. The
        # frontend drives STT/TTS with the Web Speech API and persists
        # transcript/cost through the same session endpoints.
        from app.voice.signaling import DEFAULT_STUN

        session = VoiceSession(
            current_state="lobby",
            persona_id=req.persona_id,
            preset_id=req.preset_id,
            session_mode="practice",
            turn_taking_mode=req.turn_taking_mode,
            state_context={"ice_servers": DEFAULT_STUN},
        )
        db.add(session)
        await db.commit()
        await db.refresh(session)
        return {
            "session_id": str(session.id),
            "ephemeral_key": "",
            "ice_servers": DEFAULT_STUN,
            "realtime_session_id": None,
            "sdp_endpoint": None,
            "practice": True,
        }

    try:
        session, ephemeral_key = await create_voice_session(
            db,
            str(req.persona_id),
            str(req.preset_id),
            session_mode=req.session_mode,
            turn_taking_mode=req.turn_taking_mode,
            persona={
                "system_prompt_template": persona.system_prompt_template,
                "voice_id": persona.voice_id,
            },
            preset={
                "question_types": preset.question_types,
                "duration_minutes": preset.duration_minutes,
            },
        )
    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=502,
            detail=f"OpenAI Realtime API unavailable (status {e.response.status_code}). "
            f"Check OPENAI_API_KEY and network access.",
        )
    except httpx.RequestError as e:
        raise HTTPException(
            status_code=502,
            detail=f"OpenAI Realtime API unreachable: {e.__class__.__name__}",
        )
    return {
        "session_id": str(session.id),
        "ephemeral_key": ephemeral_key,
        "ice_servers": session.state_context.get("ice_servers"),
        "realtime_session_id": session.realtime_session_id,
        # Provider-agnostic: frontend POSTs its SDP offer here with the ephemeral
        # key. Backend REALTIME_BASE_URL picks any OpenAI-compatible endpoint.
        "sdp_endpoint": f"{settings.realtime_base_url}/calls",
        "practice": False,
    }


@router.post("/state/transition")
async def state_transition(
    req: StateTransitionRequest,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """Single ingress for state machine input (STATE-001, PRE-002)."""
    from app.event_log import log_event

    try:
        result = await handle_event(db, req.session_id, req.event, req.context)
    except InvalidTransition as e:
        raise HTTPException(status_code=409, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    event_payload = {
        "type": "state_change",
        "from_state": result.from_state.value,
        "to_state": result.to_state.value,
        "context": result.context,
        "timestamp_ms": req.timestamp_ms,
    }
    await broker.publish(req.session_id, event_payload)
    await log_event(
        db,
        req.session_id,
        "client_signal",
        {"event": req.event, "context": req.context},
        req.timestamp_ms,
    )

    return {
        "session_id": req.session_id,
        "from_state": result.from_state.value,
        "to_state": result.to_state.value,
    }


@router.post("/state/error")
async def state_error(
    req: StateTransitionRequest,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """ERROR_RECOVERY ingress (STATE-002)."""
    from app.voice.error_recovery import error_recovery

    error_type = req.context.get("type", "connection_drop")
    if error_type == "connection_drop":
        result = await error_recovery.handle_connection_drop(db, req.session_id)
        return {
            "recovered": result.success,
            "token": result.token,
            "fallback": result.fallback,
        }
    elif error_type == "mic_error":
        try:
            result = await error_recovery.handle_mic_error(db, req.session_id)
        except InvalidTransition as e:
            raise HTTPException(status_code=409, detail=str(e))
        return result
    elif error_type == "api_error":
        try:
            result = await error_recovery.handle_api_error(
                db, req.session_id, req.context.get("detail", "")
            )
        except InvalidTransition as e:
            raise HTTPException(status_code=409, detail=str(e))
        return result
    else:
        raise HTTPException(status_code=400, detail=f"Unknown error type: {error_type}")


@router.get("/session/{session_id}/state")
async def get_state(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """STATE-004: State snapshot for SSE resync on reconnect."""
    result = await db.execute(
        select(VoiceSession.current_state, VoiceSession.state_context).where(
            VoiceSession.id == session_id
        )
    )
    row = result.first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"current_state": row[0], "state_context": row[1]}


@router.get("/session/{session_id}/meta")
async def get_session_meta(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """Session metadata for debrief: timing, cost, mode."""
    result = await db.execute(
        select(
            VoiceSession.started_at,
            VoiceSession.ended_at,
            VoiceSession.cost_usd,
            VoiceSession.cost_unverified,
            VoiceSession.session_mode,
        ).where(VoiceSession.id == session_id)
    )
    row = result.first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    return {
        "started_at": row[0].isoformat() if row[0] else None,
        "ended_at": row[1].isoformat() if row[1] else None,
        "cost_usd": row[2],
        "cost_unverified": row[3],
        "session_mode": row[4],
    }


@router.get("/session/{session_id}/cost")
async def get_cost(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """VOICE-005: Running cost."""
    result = await db.execute(
        select(VoiceSession.cost_usd, VoiceSession.cost_unverified).where(
            VoiceSession.id == session_id
        )
    )
    row = result.first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"cost_usd": row[0], "cost_unverified": row[1]}


class CostRecordRequest(BaseModel):
    tokens_in: int = Field(0, ge=0)
    tokens_out: int = Field(0, ge=0)
    audio_duration_seconds: float = Field(0.0, ge=0, le=3600.0)
    transport: Literal["realtime_api", "gateway"] = "realtime_api"


@router.post("/session/{session_id}/cost/record")
async def record_cost(
    session_id: str,
    req: CostRecordRequest,
    db: AsyncSession = Depends(get_db),
    _key: str = Depends(verify_api_key),
):
    """VOICE-005: Append a ledger row for a response.done event."""
    from app.models import ModelCall
    from app.voice.cost import record_cost as build_cost_row

    row_data = build_cost_row(
        session_id=session_id,
        tokens_in=req.tokens_in,
        tokens_out=req.tokens_out,
        audio_duration_seconds=req.audio_duration_seconds,
        transport=req.transport,
    )
    db.add(ModelCall(**row_data))

    new_cost = row_data["cost_usd"]
    await db.execute(
        VoiceSession.__table__.update()
        .where(VoiceSession.id == session_id)
        .values(cost_usd=VoiceSession.cost_usd + new_cost)
    )
    await db.commit()

    return {"recorded": True, "cost_usd": new_cost}


@router.get("/sse/events")
async def sse_events(
    session_id: str = Query(...),
    since: int = Query(0),
    _cap: str = Depends(verify_sse_capability),
):
    """SSE endpoint for state machine events, cost ticks, pacing (ADR-013, STATE-004)."""
    queue, missed = await broker.subscribe(session_id, since)

    async def event_generator():
        try:
            for event in missed:
                yield {"event": "message", "data": json.dumps(event)}
            while True:
                event = await asyncio.wait_for(queue.get(), timeout=30)
                yield {"event": "message", "data": json.dumps(event)}
        except TimeoutError:
            yield {"event": "ping", "data": ""}
        finally:
            await broker.unsubscribe(session_id, queue)

    return EventSourceResponse(event_generator())
