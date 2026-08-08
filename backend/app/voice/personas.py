from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import InterviewerPersona
from app.voice.prompts import render_persona_prompt

DEFAULT_PERSONAS = [
    {
        "name": "Alex",
        "culture": "big-tech-formal",
        "seniority": "senior-bar-raiser",
        "personality": "neutral-professional",
        "voice_id": "alloy",
    },
    {
        "name": "Jordan",
        "culture": "big-tech-formal",
        "seniority": "senior-bar-raiser",
        "personality": "tough-griller",
        "voice_id": "onyx",
    },
    {
        "name": "Sam",
        "culture": "startup-casual",
        "seniority": "staff-plus",
        "personality": "supportive-mentor",
        "voice_id": "nova",
    },
    {
        "name": "Morgan",
        "culture": "startup-casual",
        "seniority": "mid-level",
        "personality": "supportive-mentor",
        "voice_id": "shimmer",
    },
]


async def get_persona(db: AsyncSession, persona_id: UUID) -> InterviewerPersona | None:
    result = await db.execute(
        select(InterviewerPersona).where(InterviewerPersona.id == persona_id)
    )
    return result.scalar_one_or_none()


async def list_personas(db: AsyncSession) -> list[InterviewerPersona]:
    result = await db.execute(
        select(InterviewerPersona).order_by(InterviewerPersona.created_at)
    )
    return list(result.scalars().all())


async def seed_default_personas(db: AsyncSession) -> None:
    """Idempotent seed — called by migration and startup.

    Migration inserts placeholder rows with empty system_prompt_template.
    This function renders the full prompt and updates any row that still
    has an empty template, so the migration and Python seed stay in sync.
    """
    existing = await list_personas(db)
    if not existing:
        for p in DEFAULT_PERSONAS:
            prompt = render_persona_prompt(
                culture=p["culture"],
                seniority=p["seniority"],
                personality=p["personality"],
                name=p["name"],
            )
            db.add(
                InterviewerPersona(
                    name=p["name"],
                    culture=p["culture"],
                    seniority=p["seniority"],
                    personality=p["personality"],
                    voice_id=p["voice_id"],
                    system_prompt_template=prompt,
                    followup_rules={"max_depth": 2},
                    pacing_config={"base_ms": 800},
                    is_default=True,
                )
            )
        await db.commit()
        return

    for persona in existing:
        if persona.is_default and not persona.system_prompt_template.strip():
            prompt = render_persona_prompt(
                culture=persona.culture,
                seniority=persona.seniority,
                personality=persona.personality,
                name=persona.name,
            )
            persona.system_prompt_template = prompt
    await db.commit()
