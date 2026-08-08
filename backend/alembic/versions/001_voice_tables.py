"""Initial v2 schema — voice tables, personas, presets, event log, model_calls amendments

Revision ID: 001
Revises:
Create Date: 2026-08-08
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "voice_sessions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("current_state", sa.String(50), nullable=False, server_default="lobby"),
        sa.Column("state_context", JSONB, server_default="{}"),
        sa.Column("realtime_session_id", sa.String, nullable=True),
        sa.Column("persona_id", UUID(as_uuid=True), nullable=True),
        sa.Column("preset_id", UUID(as_uuid=True), nullable=True),
        sa.Column("session_mode", sa.String(20), server_default="exam"),
        sa.Column("turn_taking_mode", sa.String(20), server_default="ptt"),
        sa.Column("cost_unverified", sa.Boolean, server_default="false"),
        sa.Column("cost_usd", sa.Float, server_default="0.0"),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "voice_transcripts",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", UUID(as_uuid=True), sa.ForeignKey("voice_sessions.id"), nullable=False),
        sa.Column("speaker", sa.String(20), nullable=False),
        sa.Column("text", sa.Text, nullable=False),
        sa.Column("start_ms", sa.Integer, server_default="0"),
        sa.Column("end_ms", sa.Integer, server_default="0"),
        sa.Column("confidence", sa.Float, server_default="1.0"),
        sa.Column("is_final", sa.Boolean, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "transcript_corrections",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("transcript_id", UUID(as_uuid=True), sa.ForeignKey("voice_transcripts.id"), nullable=False),
        sa.Column("original_text", sa.Text, nullable=False),
        sa.Column("corrected_text", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "interviewer_personas",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("culture", sa.String(50), nullable=False),
        sa.Column("seniority", sa.String(50), nullable=False),
        sa.Column("personality", sa.String(50), nullable=False),
        sa.Column("voice_id", sa.String(50), server_default="alloy"),
        sa.Column("system_prompt_template", sa.Text, nullable=False),
        sa.Column("followup_rules", JSONB, server_default="{}"),
        sa.Column("pacing_config", JSONB, server_default="{}"),
        sa.Column("is_default", sa.Boolean, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "session_presets",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("version", sa.Integer, server_default="1"),
        sa.Column("persona_id", UUID(as_uuid=True), nullable=True),
        sa.Column("question_types", JSONB, server_default="[]"),
        sa.Column("duration_minutes", sa.Integer, server_default="30"),
        sa.Column("question_count", sa.Integer, server_default="5"),
        sa.Column("max_followup_depth", sa.Integer, server_default="2"),
        sa.Column("difficulty_curve", sa.String(20), server_default="fixed"),
        sa.Column("turn_taking_mode", sa.String(20), server_default="ptt"),
        sa.Column("session_mode", sa.String(20), server_default="exam"),
        sa.Column("coaching_signals_enabled", sa.Boolean, server_default="false"),
        sa.Column("vad_threshold", sa.Float, server_default="0.5"),
        sa.Column("silence_duration_ms", sa.Integer, server_default="1500"),
        sa.Column("thinking_time_ms", sa.Integer, server_default="15000"),
        sa.Column("is_default", sa.Boolean, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "voice_events",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", UUID(as_uuid=True), sa.ForeignKey("voice_sessions.id"), nullable=False),
        sa.Column("event_type", sa.String(50), nullable=False),
        sa.Column("data", JSONB, server_default="{}"),
        sa.Column("timestamp_ms", sa.Integer, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "coaching_events",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", UUID(as_uuid=True), sa.ForeignKey("voice_sessions.id"), nullable=False),
        sa.Column("turn_id", UUID(as_uuid=True), nullable=True),
        sa.Column("event_type", sa.String(50), nullable=False),
        sa.Column("data", JSONB, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "model_calls",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", UUID(as_uuid=True), nullable=True),
        sa.Column("turn_id", UUID(as_uuid=True), nullable=True),
        sa.Column("task_type", sa.String(30), nullable=False),
        sa.Column("model_alias", sa.String(50), nullable=False),
        sa.Column("provider_model", sa.String(100), nullable=False),
        sa.Column("prompt_version", sa.String(50), server_default="v1"),
        sa.Column("tokens_in", sa.Integer, server_default="0"),
        sa.Column("tokens_out", sa.Integer, server_default="0"),
        sa.Column("latency_ms", sa.Integer, server_default="0"),
        sa.Column("cost_usd", sa.Float, server_default="0.0"),
        sa.Column("request_hash", sa.String, nullable=True),
        sa.Column("response_json", JSONB, nullable=True),
        sa.Column("transport", sa.String(20), server_default="gateway"),
        sa.Column("audio_duration_seconds", sa.Float, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.execute("""
        INSERT INTO interviewer_personas (id, name, culture, seniority, personality, voice_id, system_prompt_template, followup_rules, pacing_config, is_default)
        VALUES
        (gen_random_uuid(), 'Alex', 'big-tech-formal', 'senior-bar-raiser', 'neutral-professional', 'alloy', 'You are Alex, a senior bar-raiser software engineer conducting a technical interview at a large technology company. Your communication style is neutral and professional.', '{}', '{"base_ms": 800}', true),
        (gen_random_uuid(), 'Jordan', 'big-tech-formal', 'senior-bar-raiser', 'tough-griller', 'onyx', 'You are Jordan, a senior bar-raiser software engineer conducting a technical interview at a large technology company. Your communication style is direct and challenging.', '{}', '{"base_ms": 800}', true),
        (gen_random_uuid(), 'Sam', 'startup-casual', 'staff-plus', 'supportive-mentor', 'nova', 'You are Sam, a staff plus software engineer conducting a technical interview at a startup company. Your communication style is warm and encouraging.', '{}', '{"base_ms": 800}', true),
        (gen_random_uuid(), 'Morgan', 'startup-casual', 'mid-level', 'supportive-mentor', 'shimmer', 'You are Morgan, a mid-level software engineer conducting a technical interview at a startup company. Your communication style is warm and encouraging.', '{}', '{"base_ms": 800}', true)
    """)

    op.execute("""
        INSERT INTO session_presets (id, name, version, persona_id, question_types, duration_minutes, question_count, max_followup_depth, difficulty_curve, turn_taking_mode, session_mode, coaching_signals_enabled, vad_threshold, silence_duration_ms, thinking_time_ms, is_default)
        SELECT gen_random_uuid(), p.name, 1, per.id, p.qt, p.dur, p.qc, p.fd, p.dc, p.tt, p.sm, p.cs, 0.5, 1500, p.tt2, true
        FROM (VALUES
          ('Big Tech System Design', '["system-design"]'::jsonb, 45, 5, 2, 'escalating', 'ptt', 'exam', false, 30000),
          ('Leadership Behavioral Round', '["behavioral"]'::jsonb, 30, 6, 3, 'fixed', 'ptt', 'exam', false, 15000),
          ('Startup Technical Deep-Dive', '["technical","project-deep-dive"]'::jsonb, 60, 4, 4, 'escalating', 'ptt', 'exam', false, 30000),
          ('Quick Behavioral Warmup', '["behavioral"]'::jsonb, 15, 4, 1, 'fixed', 'ptt', 'exam', true, 10000)
        ) AS p(name, qt, dur, qc, fd, dc, tt, sm, cs, tt2)
        LEFT JOIN interviewer_personas per ON per.name = CASE p.name
          WHEN 'Big Tech System Design' THEN 'Alex'
          WHEN 'Leadership Behavioral Round' THEN 'Jordan'
          WHEN 'Startup Technical Deep-Dive' THEN 'Sam'
          WHEN 'Quick Behavioral Warmup' THEN 'Morgan'
        END
    """)


def downgrade() -> None:
    op.drop_table("model_calls")
    op.drop_table("coaching_events")
    op.drop_table("voice_events")
    op.drop_table("session_presets")
    op.drop_table("interviewer_personas")
    op.drop_table("transcript_corrections")
    op.drop_table("voice_transcripts")
    op.drop_table("voice_sessions")