import asyncio
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import VoiceSession
from app.voice.signaling import create_new_token


@dataclass
class ReconnectResult:
    success: bool
    token: str | None = None
    fallback: str | None = None


class ErrorRecoveryHandler:
    MAX_RECONNECT_ATTEMPTS = 3
    BACKOFF_BASE_MS = 1000

    async def handle_connection_drop(self, db: AsyncSession, session_id: str) -> ReconnectResult:
        """Attempt reconnect with exponential backoff (STATE-002)."""
        from sqlalchemy import select

        result = await db.execute(
            select(VoiceSession.realtime_session_id).where(VoiceSession.id == session_id)
        )
        realtime_session_id = result.scalar_one_or_none()
        if not realtime_session_id:
            return ReconnectResult(success=False, fallback="text_mode")

        for attempt in range(self.MAX_RECONNECT_ATTEMPTS):
            try:
                token = await create_new_token(realtime_session_id)
                return ReconnectResult(success=True, token=token)
            except Exception:
                if attempt < self.MAX_RECONNECT_ATTEMPTS - 1:
                    await asyncio.sleep(self.BACKOFF_BASE_MS * (2**attempt) / 1000)

        return ReconnectResult(success=False, fallback="text_mode")

    async def handle_mic_error(self, db: AsyncSession, session_id: str) -> dict:
        """Pause state machine, signal frontend to re-request mic permission."""
        from app.state_machine import handle_event

        result = await handle_event(db, session_id, "error", {"type": "mic_error"})
        await self._emit_sse(session_id, result)
        return {"action": "pause", "message": "Mic access lost. Re-requesting permission."}

    async def handle_api_error(self, db: AsyncSession, session_id: str, error: str) -> dict:
        """Degradation: Exam Mode → text fallback (P0 has no Practice Mode)."""
        from app.state_machine import handle_event

        result = await handle_event(db, session_id, "error", {"type": "api_error", "detail": error})
        await self._emit_sse(session_id, result)
        return {"action": "mode_switch", "from": "exam", "to": "text", "reason": error}

    async def _emit_sse(self, session_id: str, result) -> None:
        from app.sse_broker import broker

        await broker.publish(
            session_id,
            {
                "type": "state_change",
                "from_state": result.from_state.value,
                "to_state": result.to_state.value,
                "context": result.context,
            },
        )


error_recovery = ErrorRecoveryHandler()
