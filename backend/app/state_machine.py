from __future__ import annotations

from enum import StrEnum
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import VoiceEvent, VoiceSession


class InterviewState(StrEnum):
    LOBBY = "lobby"
    INTRO = "intro"
    QUESTION_ASKED = "question_asked"
    CANDIDATE_ANSWERING = "candidate_answering"
    FOLLOW_UP = "follow_up"
    TRANSITION = "transition"
    WRAP_UP = "wrap_up"
    DEBRIEF = "debrief"
    SESSION_ENDED = "session_ended"
    ERROR_RECOVERY = "error_recovery"


class InvalidTransition(Exception):
    pass


VALID_TRANSITIONS: dict[InterviewState, set[InterviewState]] = {
    InterviewState.LOBBY: {InterviewState.INTRO},
    InterviewState.INTRO: {InterviewState.QUESTION_ASKED},
    InterviewState.QUESTION_ASKED: {InterviewState.CANDIDATE_ANSWERING},
    InterviewState.CANDIDATE_ANSWERING: {InterviewState.FOLLOW_UP, InterviewState.TRANSITION},
    InterviewState.FOLLOW_UP: {InterviewState.CANDIDATE_ANSWERING, InterviewState.TRANSITION},
    InterviewState.TRANSITION: {InterviewState.QUESTION_ASKED, InterviewState.WRAP_UP},
    InterviewState.WRAP_UP: {InterviewState.DEBRIEF},
    InterviewState.DEBRIEF: {InterviewState.SESSION_ENDED},
    InterviewState.SESSION_ENDED: set(),
    InterviewState.ERROR_RECOVERY: {
        InterviewState.INTRO,
        InterviewState.QUESTION_ASKED,
        InterviewState.CANDIDATE_ANSWERING,
        InterviewState.FOLLOW_UP,
        InterviewState.TRANSITION,
        InterviewState.WRAP_UP,
        InterviewState.DEBRIEF,
        InterviewState.SESSION_ENDED,
    },
}

_STATES_THAT_CAN_ENTER_ERROR = {
    InterviewState.INTRO,
    InterviewState.QUESTION_ASKED,
    InterviewState.CANDIDATE_ANSWERING,
    InterviewState.FOLLOW_UP,
    InterviewState.TRANSITION,
    InterviewState.WRAP_UP,
    InterviewState.DEBRIEF,
}

# end_session is valid from every non-terminal state; target depends on current state.
END_SESSION_TARGETS: dict[InterviewState, InterviewState] = {
    InterviewState.LOBBY: InterviewState.SESSION_ENDED,
    InterviewState.INTRO: InterviewState.WRAP_UP,
    InterviewState.QUESTION_ASKED: InterviewState.WRAP_UP,
    InterviewState.CANDIDATE_ANSWERING: InterviewState.WRAP_UP,
    InterviewState.FOLLOW_UP: InterviewState.WRAP_UP,
    InterviewState.TRANSITION: InterviewState.WRAP_UP,
    InterviewState.WRAP_UP: InterviewState.DEBRIEF,
    InterviewState.DEBRIEF: InterviewState.SESSION_ENDED,
    InterviewState.ERROR_RECOVERY: InterviewState.SESSION_ENDED,
}


EVENT_MAP: dict[str, list[tuple[InterviewState | None, InterviewState]]] = {
    "session_start": [(InterviewState.LOBBY, InterviewState.INTRO)],
    "intro_complete": [(InterviewState.INTRO, InterviewState.QUESTION_ASKED)],
    "candidate_speech_started": [
        (InterviewState.QUESTION_ASKED, InterviewState.CANDIDATE_ANSWERING),
        (InterviewState.FOLLOW_UP, InterviewState.CANDIDATE_ANSWERING),
    ],
    "turn_end": [(InterviewState.CANDIDATE_ANSWERING, InterviewState.TRANSITION)],
    "followup_needed": [(InterviewState.CANDIDATE_ANSWERING, InterviewState.FOLLOW_UP)],
    "followup_complete": [(InterviewState.FOLLOW_UP, InterviewState.TRANSITION)],
    "next_question": [(InterviewState.TRANSITION, InterviewState.QUESTION_ASKED)],
    "last_question_done": [(InterviewState.TRANSITION, InterviewState.WRAP_UP)],
    "wrap_up_complete": [(InterviewState.WRAP_UP, InterviewState.DEBRIEF)],
    "debrief_complete": [(InterviewState.DEBRIEF, InterviewState.SESSION_ENDED)],
    # Wildcard events: from_state is None, target resolved per current state.
    "error": [(None, InterviewState.ERROR_RECOVERY)],
    "end_session": [(None, None)],  # target from END_SESSION_TARGETS
    "resume": [(InterviewState.ERROR_RECOVERY, None)],  # target from context
}


class StateMachineResult:
    def __init__(self, from_state: InterviewState, to_state: InterviewState, context: dict):
        self.from_state = from_state
        self.to_state = to_state
        self.context = context


async def get_session_state(db: AsyncSession, session_id: str) -> InterviewState:
    result = await db.execute(
        select(VoiceSession.current_state).where(VoiceSession.id == session_id)
    )
    state_str = result.scalar_one_or_none()
    if state_str is None:
        raise ValueError(f"Session {session_id} not found")
    return InterviewState(state_str)


def resolve_event(
    current: InterviewState, event_name: str, context: dict[str, Any] | None = None
) -> StateMachineResult:
    """Map an event to a transition given the current state. Pure function — no DB."""
    ctx = context or {}
    candidates = EVENT_MAP.get(event_name)
    if not candidates:
        raise InvalidTransition(f"Unknown event: {event_name}")

    for from_state, to_state in candidates:
        if from_state is None:
            if event_name == "error":
                if current in _STATES_THAT_CAN_ENTER_ERROR:
                    return StateMachineResult(current, InterviewState.ERROR_RECOVERY, ctx)
                raise InvalidTransition(f"Event 'error' not valid in state {current}")
            if event_name == "end_session":
                target = END_SESSION_TARGETS.get(current)
                if target is None:
                    raise InvalidTransition(f"Event 'end_session' not valid in state {current}")
                return StateMachineResult(current, target, ctx)
            continue
        if from_state == current:
            if event_name == "resume":
                resume_to = InterviewState(ctx.get("resume_to", current.value))
                if resume_to not in VALID_TRANSITIONS[InterviewState.ERROR_RECOVERY]:
                    raise InvalidTransition(f"Cannot resume to {resume_to}")
                return StateMachineResult(current, resume_to, ctx)
            if to_state not in VALID_TRANSITIONS.get(current, set()):
                raise InvalidTransition(f"{current} -> {to_state}")
            return StateMachineResult(current, to_state, ctx)

    raise InvalidTransition(f"Event '{event_name}' not valid in state {current}")


async def persist_transition(
    db: AsyncSession,
    session_id: str,
    result: StateMachineResult,
) -> None:
    """Atomic conditional update: prevents lost-update races on concurrent transitions.

    Uses UPDATE ... WHERE current_state = :old to detect stale reads.
    If another request changed the state between our read and write, rowcount=0
    and we raise — the caller retries or surfaces the conflict.
    """
    update_result = await db.execute(
        VoiceSession.__table__.update()
        .where(VoiceSession.id == session_id)
        .where(VoiceSession.current_state == result.from_state.value)
        .values(current_state=result.to_state.value, state_context=result.context)
    )
    if update_result.rowcount == 0:
        raise InvalidTransition(
            f"State changed concurrently for session {session_id} "
            f"(expected {result.from_state.value})"
        )

    event = VoiceEvent(
        session_id=session_id,
        event_type="state_change",
        data={
            "from": result.from_state.value,
            "to": result.to_state.value,
            "context": result.context,
        },
        timestamp_ms=int(result.context.get("timestamp_ms", 0)),
    )
    db.add(event)
    await db.commit()

    if result.to_state == InterviewState.SESSION_ENDED:
        from datetime import UTC, datetime

        from sqlalchemy import update

        from app.sse_broker import broker

        await db.execute(
            update(VoiceSession.__table__)
            .where(VoiceSession.id == session_id)
            .values(ended_at=datetime.now(UTC))
        )
        await db.commit()
        # Publish the terminal transition before evicting subscribers, or the
        # live SSE stream never sees the session end.
        await broker.publish(
            session_id,
            {
                "type": "state_change",
                "from_state": result.from_state.value,
                "to_state": result.to_state.value,
                "context": result.context,
            },
        )
        await broker.cleanup_session(session_id)


async def handle_event(
    db: AsyncSession,
    session_id: str,
    event_name: str,
    context: dict[str, Any] | None = None,
) -> StateMachineResult:
    """Single ingress point — called by POST /state/transition."""
    current = await get_session_state(db, session_id)
    result = resolve_event(current, event_name, context)
    await persist_transition(db, session_id, result)
    return result


async def can_enter_error_recovery(state: InterviewState) -> bool:
    return state in _STATES_THAT_CAN_ENTER_ERROR
