from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.voice.transcript import get_transcript, save_segment

router = APIRouter(prefix="/api/v2/voice", tags=["transcript"])


class TranscriptSegmentRequest(BaseModel):
    session_id: UUID
    speaker: str
    text: str
    start_ms: int = 0
    end_ms: int = 0
    confidence: float = 1.0
    is_final: bool = True


@router.post("/transcript/segment")
async def create_segment(
    req: TranscriptSegmentRequest,
    db: AsyncSession = Depends(get_db),
):
    """TRANS-001: Save a transcript segment."""
    segment = await save_segment(
        db,
        req.session_id,
        req.speaker,
        req.text,
        req.start_ms,
        req.end_ms,
        req.confidence,
        req.is_final,
    )
    return {"id": str(segment.id), "text": segment.text}


@router.get("/transcript/{session_id}")
async def list_transcript(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    return await get_transcript(db, session_id)


class CorrectionRequest(BaseModel):
    segment_id: UUID
    original_text: str
    corrected_text: str


@router.post("/transcript/correct")
async def correct_segment(
    req: CorrectionRequest,
    db: AsyncSession = Depends(get_db),
):
    """TRANS-003: Post-session transcript correction."""
    from app.models import TranscriptCorrection

    correction = TranscriptCorrection(
        transcript_id=req.segment_id,
        original_text=req.original_text,
        corrected_text=req.corrected_text,
    )
    db.add(correction)
    await db.commit()
    return {"id": str(correction.id), "corrected": True}
