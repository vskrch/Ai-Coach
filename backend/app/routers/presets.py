from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import SessionPreset

router = APIRouter(prefix="/api/v2/presets", tags=["presets"])


class PresetCreate(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str
    version: int = 1
    persona_id: UUID | None = None
    question_types: list[str] = []
    duration_minutes: int = 30
    question_count: int = 5
    max_followup_depth: int = 2
    difficulty_curve: str = "fixed"
    turn_taking_mode: str = "ptt"
    session_mode: str = "exam"
    coaching_signals_enabled: bool = False
    vad_threshold: float = 0.5
    silence_duration_ms: int = 1500
    thinking_time_ms: int = 15000


@router.get("")
async def list_presets(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionPreset).order_by(SessionPreset.created_at))
    presets = result.scalars().all()
    return [
        {
            "id": str(p.id),
            "name": p.name,
            "version": p.version,
            "persona_id": str(p.persona_id) if p.persona_id else None,
            "question_types": p.question_types,
            "duration_minutes": p.duration_minutes,
            "question_count": p.question_count,
            "max_followup_depth": p.max_followup_depth,
            "difficulty_curve": p.difficulty_curve,
            "turn_taking_mode": p.turn_taking_mode,
            "session_mode": p.session_mode,
            "coaching_signals_enabled": p.coaching_signals_enabled,
            "is_default": p.is_default,
        }
        for p in presets
    ]


@router.get("/{preset_id}")
async def get_preset(preset_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionPreset).where(SessionPreset.id == preset_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Preset not found")
    return {
        "id": str(p.id),
        "name": p.name,
        "version": p.version,
        "persona_id": str(p.persona_id) if p.persona_id else None,
        "question_types": p.question_types,
        "duration_minutes": p.duration_minutes,
        "question_count": p.question_count,
        "max_followup_depth": p.max_followup_depth,
        "difficulty_curve": p.difficulty_curve,
        "turn_taking_mode": p.turn_taking_mode,
        "session_mode": p.session_mode,
        "coaching_signals_enabled": p.coaching_signals_enabled,
        "is_default": p.is_default,
    }


@router.post("")
async def create_preset(req: PresetCreate, db: AsyncSession = Depends(get_db)):
    data = req.model_dump()
    preset = SessionPreset(**data, is_default=False)
    db.add(preset)
    await db.commit()
    await db.refresh(preset)
    return {"id": str(preset.id), "name": preset.name}


@router.put("/{preset_id}")
async def update_preset(preset_id: UUID, req: PresetCreate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionPreset).where(SessionPreset.id == preset_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Preset not found")
    if p.is_default:
        raise HTTPException(status_code=403, detail="Cannot modify default preset")
    data = req.model_dump()
    for key, val in data.items():
        setattr(p, key, val)
    await db.commit()
    return {"id": str(p.id), "updated": True}


@router.delete("/{preset_id}")
async def delete_preset(preset_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SessionPreset).where(SessionPreset.id == preset_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Preset not found")
    if p.is_default:
        raise HTTPException(status_code=403, detail="Cannot delete default preset")
    await db.delete(p)
    await db.commit()
    return {"deleted": True}
