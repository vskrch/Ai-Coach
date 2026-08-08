from sqlalchemy.ext.asyncio import AsyncSession

from app.models import VoiceEvent


async def log_event(
    db: AsyncSession,
    session_id: str,
    event_type: str,
    data: dict,
    timestamp_ms: int,
) -> None:
    """Append-only event log for debugging and playback (STATE-005 / RECORD-002)."""
    db.add(
        VoiceEvent(
            session_id=session_id,
            event_type=event_type,
            data=data,
            timestamp_ms=timestamp_ms,
        )
    )
    await db.commit()


async def get_timeline(db: AsyncSession, session_id: str) -> list[dict]:
    result = await db.execute(
        VoiceEvent.__table__.select()
        .where(VoiceEvent.session_id == session_id)
        .order_by(VoiceEvent.timestamp_ms)
    )
    rows = result.fetchall()
    return [
        {
            "t": row.timestamp_ms,
            "type": row.event_type,
            "data": row.data,
        }
        for row in rows
    ]
