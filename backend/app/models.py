from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class VoiceSession(Base):
    __tablename__ = "voice_sessions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    current_state: Mapped[str] = mapped_column(String(50), default="lobby")
    state_context: Mapped[dict] = mapped_column(JSONB, default=dict)
    realtime_config: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    realtime_session_id: Mapped[str | None] = mapped_column(String, nullable=True)
    persona_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    preset_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    session_mode: Mapped[str] = mapped_column(String(20), default="exam")
    turn_taking_mode: Mapped[str] = mapped_column(String(20), default="ptt")
    cost_unverified: Mapped[bool] = mapped_column(Boolean, default=False)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    transcripts: Mapped[list["VoiceTranscript"]] = relationship(back_populates="session")
    events: Mapped[list["VoiceEvent"]] = relationship(back_populates="session")


class VoiceTranscript(Base):
    __tablename__ = "voice_transcripts"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("voice_sessions.id"))
    speaker: Mapped[str] = mapped_column(String(20))
    text: Mapped[str] = mapped_column(Text)
    start_ms: Mapped[int] = mapped_column(Integer, default=0)
    end_ms: Mapped[int] = mapped_column(Integer, default=0)
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    is_final: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    session: Mapped[VoiceSession] = relationship(back_populates="transcripts")
    corrections: Mapped[list["TranscriptCorrection"]] = relationship(back_populates="transcript")


class TranscriptCorrection(Base):
    __tablename__ = "transcript_corrections"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    transcript_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("voice_transcripts.id")
    )
    original_text: Mapped[str] = mapped_column(Text)
    corrected_text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    transcript: Mapped[VoiceTranscript] = relationship(back_populates="corrections")


class InterviewerPersona(Base):
    __tablename__ = "interviewer_personas"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(100))
    culture: Mapped[str] = mapped_column(String(50))
    seniority: Mapped[str] = mapped_column(String(50))
    personality: Mapped[str] = mapped_column(String(50))
    voice_id: Mapped[str] = mapped_column(String(50), default="alloy")
    system_prompt_template: Mapped[str] = mapped_column(Text)
    followup_rules: Mapped[dict] = mapped_column(JSONB, default=dict)
    pacing_config: Mapped[dict] = mapped_column(JSONB, default=dict)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SessionPreset(Base):
    __tablename__ = "session_presets"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(200))
    version: Mapped[int] = mapped_column(Integer, default=1)
    persona_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    question_types: Mapped[list] = mapped_column(JSONB, default=list)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30)
    question_count: Mapped[int] = mapped_column(Integer, default=5)
    max_followup_depth: Mapped[int] = mapped_column(Integer, default=2)
    difficulty_curve: Mapped[str] = mapped_column(String(20), default="fixed")
    turn_taking_mode: Mapped[str] = mapped_column(String(20), default="ptt")
    session_mode: Mapped[str] = mapped_column(String(20), default="exam")
    coaching_signals_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    vad_threshold: Mapped[float] = mapped_column(Float, default=0.5)
    silence_duration_ms: Mapped[int] = mapped_column(Integer, default=1500)
    thinking_time_ms: Mapped[int] = mapped_column(Integer, default=15000)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class VoiceEvent(Base):
    __tablename__ = "voice_events"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("voice_sessions.id"))
    event_type: Mapped[str] = mapped_column(String(50))
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    timestamp_ms: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    session: Mapped[VoiceSession] = relationship(back_populates="events")


class ModelCall(Base):
    __tablename__ = "model_calls"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    turn_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    task_type: Mapped[str] = mapped_column(String(30))
    model_alias: Mapped[str] = mapped_column(String(50))
    provider_model: Mapped[str] = mapped_column(String(100))
    prompt_version: Mapped[str] = mapped_column(String(50), default="v1")
    tokens_in: Mapped[int] = mapped_column(Integer, default=0)
    tokens_out: Mapped[int] = mapped_column(Integer, default=0)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    request_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    response_json: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    transport: Mapped[str] = mapped_column(String(20), default="gateway")
    audio_duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CoachingEvent(Base):
    __tablename__ = "coaching_events"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("voice_sessions.id"))
    turn_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    event_type: Mapped[str] = mapped_column(String(50))
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
