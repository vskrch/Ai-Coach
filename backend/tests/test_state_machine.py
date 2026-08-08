"""State machine unit tests — pure function tests, no DB needed."""
from app.state_machine import (
    InterviewState,
    InvalidTransition,
    resolve_event,
)


def test_session_start_from_lobby():
    result = resolve_event(InterviewState.LOBBY, "session_start")
    assert result.to_state == InterviewState.INTRO


def test_intro_to_question_asked():
    result = resolve_event(InterviewState.INTRO, "intro_complete")
    assert result.to_state == InterviewState.QUESTION_ASKED


def test_question_to_candidate_answering():
    result = resolve_event(InterviewState.QUESTION_ASKED, "candidate_speech_started")
    assert result.to_state == InterviewState.CANDIDATE_ANSWERING


def test_turn_end_to_transition():
    result = resolve_event(InterviewState.CANDIDATE_ANSWERING, "turn_end")
    assert result.to_state == InterviewState.TRANSITION


def test_followup_loop():
    result = resolve_event(InterviewState.CANDIDATE_ANSWERING, "followup_needed")
    assert result.to_state == InterviewState.FOLLOW_UP
    result2 = resolve_event(InterviewState.FOLLOW_UP, "followup_complete")
    assert result2.to_state == InterviewState.TRANSITION


def test_transition_to_next_question():
    result = resolve_event(InterviewState.TRANSITION, "next_question")
    assert result.to_state == InterviewState.QUESTION_ASKED


def test_transition_to_wrap_up():
    result = resolve_event(InterviewState.TRANSITION, "last_question_done")
    assert result.to_state == InterviewState.WRAP_UP


def test_full_lifecycle():
    state = InterviewState.LOBBY
    events = [
        "session_start",
        "intro_complete",
        "candidate_speech_started",
        "turn_end",
        "next_question",
        "candidate_speech_started",
        "turn_end",
        "last_question_done",
        "wrap_up_complete",
        "debrief_complete",
    ]
    expected = [
        InterviewState.INTRO,
        InterviewState.QUESTION_ASKED,
        InterviewState.CANDIDATE_ANSWERING,
        InterviewState.TRANSITION,
        InterviewState.QUESTION_ASKED,
        InterviewState.CANDIDATE_ANSWERING,
        InterviewState.TRANSITION,
        InterviewState.WRAP_UP,
        InterviewState.DEBRIEF,
        InterviewState.SESSION_ENDED,
    ]
    for event, exp in zip(events, expected):
        result = resolve_event(state, event)
        assert result.to_state == exp, f"{event}: {result.to_state} != {exp}"
        state = result.to_state


def test_invalid_transition_raises():
    import pytest

    with pytest.raises(InvalidTransition):
        resolve_event(InterviewState.LOBBY, "turn_end")


def test_unknown_event_raises():
    import pytest

    with pytest.raises(InvalidTransition):
        resolve_event(InterviewState.INTRO, "bogus_event")


def test_resume_from_error_recovery():
    result = resolve_event(
        InterviewState.ERROR_RECOVERY,
        "resume",
        {"resume_to": "candidate_answering"},
    )
    assert result.to_state == InterviewState.CANDIDATE_ANSWERING


def test_error_from_any_active_state():
    for state in [
        InterviewState.INTRO,
        InterviewState.QUESTION_ASKED,
        InterviewState.CANDIDATE_ANSWERING,
        InterviewState.FOLLOW_UP,
        InterviewState.TRANSITION,
        InterviewState.WRAP_UP,
        InterviewState.DEBRIEF,
    ]:
        result = resolve_event(state, "error")
        assert result.to_state == InterviewState.ERROR_RECOVERY


def test_end_session_mid_interview_to_wrap_up():
    for state in [
        InterviewState.INTRO,
        InterviewState.QUESTION_ASKED,
        InterviewState.CANDIDATE_ANSWERING,
        InterviewState.FOLLOW_UP,
        InterviewState.TRANSITION,
    ]:
        result = resolve_event(state, "end_session")
        assert result.to_state == InterviewState.WRAP_UP, state


def test_end_session_from_wrap_up_to_debrief():
    result = resolve_event(InterviewState.WRAP_UP, "end_session")
    assert result.to_state == InterviewState.DEBRIEF


def test_end_session_from_debrief_to_ended():
    result = resolve_event(InterviewState.DEBRIEF, "end_session")
    assert result.to_state == InterviewState.SESSION_ENDED


def test_end_session_from_lobby_to_ended():
    result = resolve_event(InterviewState.LOBBY, "end_session")
    assert result.to_state == InterviewState.SESSION_ENDED


def test_end_session_from_error_recovery_to_ended():
    result = resolve_event(InterviewState.ERROR_RECOVERY, "end_session")
    assert result.to_state == InterviewState.SESSION_ENDED


def test_end_session_from_ended_raises():
    import pytest

    with pytest.raises(InvalidTransition):
        resolve_event(InterviewState.SESSION_ENDED, "end_session")


if __name__ == "__main__":
    test_session_start_from_lobby()
    test_intro_to_question_asked()
    test_question_to_candidate_answering()
    test_turn_end_to_transition()
    test_followup_loop()
    test_transition_to_next_question()
    test_transition_to_wrap_up()
    test_full_lifecycle()
    test_invalid_transition_raises()
    test_unknown_event_raises()
    test_resume_from_error_recovery()
    test_error_from_any_active_state()
    test_end_session_mid_interview_to_wrap_up()
    test_end_session_from_wrap_up_to_debrief()
    test_end_session_from_debrief_to_ended()
    test_end_session_from_lobby_to_ended()
    test_end_session_from_error_recovery_to_ended()
    test_end_session_from_ended_raises()
    print("All state machine tests passed.")
