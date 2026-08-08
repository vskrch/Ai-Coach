from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import InterviewerPersona

router = APIRouter(prefix="/api/v2/personas", tags=["personas"])


@router.get("")
async def list_personas(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(InterviewerPersona).order_by(InterviewerPersona.created_at)
    )
    personas = result.scalars().all()
    return [
        {
            "id": str(p.id),
            "name": p.name,
            "culture": p.culture,
            "seniority": p.seniority,
            "personality": p.personality,
            "voice_id": p.voice_id,
            "is_default": p.is_default,
        }
        for p in personas
    ]
