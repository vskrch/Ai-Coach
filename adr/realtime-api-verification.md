# Realtime API Capability Verification (PRE-001)

**Status:** Pending verification against live API
**Date:** 2026-08-08

## Assumptions to Verify

| # | Assumption | Verification method | If fails |
|---|------------|---------------------|----------|
| 1 | `session.update` applies `instructions` to next response, not in-flight | Start session, send response, `session.update` mid-response, observe | ADR-015 phase prompts batch to turn boundaries |
| 2 | `response.create` has no "delay before response" parameter | Read API reference; try timing field | HUMAN-003 pacing MUST be client-side audio gating |
| 3 | `turn_detection` `silence_duration_ms` is single threshold, not floor+ceiling | Read API reference | TURN-003 thinking-time MUST be client-side UX only |
| 4 | `conversation.item.input_audio_transcription.completed` fires after turn-end, not at turn-end | Observe event timing vs `speech_stopped` | State machine needs different turn-end signal |
| 5 | `speech_started` / `speech_stopped` are authoritative turn-boundary signals | Observe event order | These become primary state-transition triggers |
| 6 | Tools are function tools the model calls, not client-side functions | Send tool definitions, observe model invoking | State transitions driven by tool-call events |

## Implementation Status

The current implementation (P0) uses PTT mode, which makes assumption #4
moot — turn-end is the button/spacebar release, a client-derived signal.
Assumptions #1–#3 affect P1 features (HUMAN-002, HUMAN-003, TURN-003) and
should be verified before P1 implementation.

## How to Run Verification

```bash
# Requires OPENAI_API_KEY in environment
cd backend && source .venv/bin/activate
python -m app.voice.verify_realtime
```

(Verification script to be written before P1 implementation begins.)