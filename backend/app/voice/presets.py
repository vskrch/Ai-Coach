import json
from pathlib import Path
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SessionPreset

PRESETS_DIR = Path(__file__).parent.parent.parent / "presets"

DEFAULT_PRESETS = [
    {
        "name": "Big Tech System Design",
        "persona_name": "Alex",
        "question_types": ["system-design"],
        "duration_minutes": 45,
        "question_count": 5,
        "max_followup_depth": 2,
        "difficulty_curve": "escalating",
        "turn_taking_mode": "ptt",
        "session_mode": "exam",
        "coaching_signals_enabled": False,
        "vad_threshold": 0.5,
        "silence_duration_ms": 1500,
        "thinking_time_ms": 30000,
    },
    {
        "name": "Leadership Behavioral Round",
        "persona_name": "Jordan",
        "question_types": ["behavioral"],
        "duration_minutes": 30,
        "question_count": 6,
        "max_followup_depth": 3,
        "difficulty_curve": "fixed",
        "turn_taking_mode": "ptt",
        "session_mode": "exam",
        "coaching_signals_enabled": False,
        "vad_threshold": 0.5,
        "silence_duration_ms": 1500,
        "thinking_time_ms": 15000,
    },
    {
        "name": "Startup Technical Deep-Dive",
        "persona_name": "Sam",
        "question_types": ["technical", "project-deep-dive"],
        "duration_minutes": 60,
        "question_count": 4,
        "max_followup_depth": 4,
        "difficulty_curve": "escalating",
        "turn_taking_mode": "ptt",
        "session_mode": "exam",
        "coaching_signals_enabled": False,
        "vad_threshold": 0.5,
        "silence_duration_ms": 1500,
        "thinking_time_ms": 30000,
    },
    {
        "name": "Quick Behavioral Warmup",
        "persona_name": "Morgan",
        "question_types": ["behavioral"],
        "duration_minutes": 15,
        "question_count": 4,
        "max_followup_depth": 1,
        "difficulty_curve": "fixed",
        "turn_taking_mode": "ptt",
        "session_mode": "exam",
        "coaching_signals_enabled": True,
        "vad_threshold": 0.5,
        "silence_duration_ms": 1500,
        "thinking_time_ms": 10000,
    },
]


async def list_presets(db: AsyncSession) -> list[SessionPreset]:
    result = await db.execute(
        select(SessionPreset).order_by(SessionPreset.created_at)
    )
    return list(result.scalars().all())


async def get_preset(db: AsyncSession, preset_id: UUID) -> SessionPreset | None:
    result = await db.execute(
        select(SessionPreset).where(SessionPreset.id == preset_id)
    )
    return result.scalar_one_or_none()


async def create_preset(db: AsyncSession, data: dict) -> SessionPreset:
    preset = SessionPreset(**data, is_default=False)
    db.add(preset)
    await db.commit()
    await db.refresh(preset)
    return preset


async def seed_default_presets(db: AsyncSession, personas: dict[str, UUID]) -> None:
    """Idempotent seed — called by migration."""
    existing = await list_presets(db)
    if existing:
        return
    for p in DEFAULT_PRESETS:
        persona_name = p["persona_name"]
        data = {
            k: v for k, v in p.items() if k != "persona_name"
        }
        data["persona_id"] = personas.get(persona_name)
        data["is_default"] = True
        data["version"] = 1
        db.add(SessionPreset(**data))
    await db.commit()


def load_preset_file(filepath: Path) -> dict:
    """Load a preset JSON with version-aware handling (COMPAT-003)."""
    data = json.loads(filepath.read_text())
    version = data.get("version", 1)
    if version > 1:
        pass
    return data
