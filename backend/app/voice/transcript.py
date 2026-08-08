from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import VoiceTranscript


async def save_segment(
    db: AsyncSession,
    session_id: UUID,
    speaker: str,
    text: str,
    start_ms: int = 0,
    end_ms: int = 0,
    confidence: float = 1.0,
    is_final: bool = True,
) -> VoiceTranscript:
    """Buffered write of a transcript segment (TRANS-001)."""
    segment = VoiceTranscript(
        session_id=session_id,
        speaker=speaker,
        text=text,
        start_ms=start_ms,
        end_ms=end_ms,
        confidence=confidence,
        is_final=is_final,
    )
    db.add(segment)
    await db.commit()
    await db.refresh(segment)
    return segment


async def get_transcript(db: AsyncSession, session_id: UUID) -> list[dict]:
    result = await db.execute(
        select(VoiceTranscript)
        .where(VoiceTranscript.session_id == session_id)
        .order_by(VoiceTranscript.start_ms)
    )
    rows = result.scalars().all()
    return [
        {
            "id": str(r.id),
            "speaker": r.speaker,
            "text": r.text,
            "start_ms": r.start_ms,
            "end_ms": r.end_ms,
            "confidence": r.confidence,
            "is_final": r.is_final,
        }
        for r in rows
    ]
