# Event Contract — State Machine ↔ Realtime API

**Status:** Proposed
**Date:** 2026-08-08
**Gates:** STATE-001 implementation

## Purpose

The state machine (STATE-001) and the OpenAI Realtime API both drive the
conversation. This contract defines who emits what, who consumes it, and how
it reaches the backend.

## Transport Summary

| Direction | Channel | Purpose |
|-----------|---------|---------|
| Electron → Backend | POST `/api/v2/voice/state/transition` | All state transitions |
| Electron → Backend | POST `/api/v2/voice/state/error` | Error recovery |
| Backend → Electron | SSE `/api/v2/voice/sse/events` | State changes, cost ticks, pacing |
| Electron → OpenAI | WebRTC data channel | Audio + Realtime API events |
| OpenAI → Electron | WebRTC data channel | Audio + Realtime API events |

## Transition Event Map

| Transition | Trigger event | Emitted by | Backend action |
|------------|---------------|------------|----------------|
| `LOBBY → INTRO` | User clicks "Start" | Electron | Create session, return token |
| `INTRO → QUESTION_ASKED` | `response.audio_transcript.done` (intro completes) | OpenAI → Electron | Transition, persist context |
| `QUESTION_ASKED → CANDIDATE_ANSWERING` | `input_audio_buffer.speech_started` (candidate speaks) | OpenAI → Electron | Transition |
| `CANDIDATE_ANSWERING → TRANSITION` | PTT release (button/spacebar) — authoritative | Electron (client-derived) | Transition, trigger eval |
| `CANDIDATE_ANSWERING → FOLLOW_UP` | Backend eval decides follow-up needed | Backend | Transition |
| `FOLLOW_UP → CANDIDATE_ANSWERING` | `input_audio_buffer.speech_started` | OpenAI → Electron | Transition |
| `FOLLOW_UP → TRANSITION` | PTT release | Electron | Transition |
| `TRANSITION → QUESTION_ASKED` | Next question triggered | Backend | Transition |
| `TRANSITION → WRAP_UP` | Last question done | Backend | Transition |
| `WRAP_UP → DEBRIEF` | Wrap-up complete | Electron | Transition |
| `DEBRIEF → SESSION_ENDED` | Debrief complete | Electron | Transition |
| `* → ERROR_RECOVERY` | `RTCPeerConnection.onconnectionstatechange = failed` | Electron | Transition, start recovery |

## Client → Backend Transport

SSE is server→client only. All transition triggers from the client use POST
`/api/v2/voice/state/transition` with:
```json
{
  "session_id": "uuid",
  "event": "event_name",
  "context": {},
  "timestamp_ms": 1234567890
}
```

## Tool-call Handling

When the Realtime API model invokes `submit_answer` / `request_hint` /
`end_session`, the data channel emits `response.function_call_arguments.done`.
Electron forwards to backend via `/state/transition` with `event: "tool_call"`.

| Tool call | Transition |
|-----------|------------|
| `submit_answer` | `CANDIDATE_ANSWERING → TRANSITION` (trigger eval) |
| `request_hint` | Stay in `CANDIDATE_ANSWERING`, inject hint |
| `end_session` | `* → WRAP_UP` |

## Key Design Decision

The `conversation.item.input_audio_transcription.completed` event from OpenAI
is NOT used as a turn-end signal. It fires after transcription completes,
which lags behind the actual turn boundary. In PTT mode, the button/spacebar
release is the authoritative turn-end signal. In VAD mode (P1),
`input_audio_buffer.speech_stopped` + silence_duration is the signal.