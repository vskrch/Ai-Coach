# Architecture Decision Records — Interview Practice Coach

**Project:** AI Interview Practice Coach (mock interviews with live voice conversations, intent classification, rubric scoring, evidence-linked feedback)
**Author:** Solo build
**Date:** 2026-08-07 (v1) | 2026-08-08 (v2 — voice & interviewer simulation)
**Status legend:** Proposed | Accepted | Deferred | Superseded
**Phase legend:** P0 (Voice MVP) | P1 (Human Feel) | P2 (Polish & Analytics)

## Version History

| Version | Date | Summary |
|---------|------|---------|
| v1 | 2026-08-07 | Text-only MVP with 13 ADRs (see `design-doc-v1.md`) |
| v2 | 2026-08-08 | Live voice conversations, interviewer simulation, 20 ADRs |

## Index

| # | Decision | Status | Phase |
|---|----------|--------|-------|
| ADR-001 | Modular monolith backend | Accepted | — |
| ADR-002 | Reuse Electron shell for v1 frontend | Accepted | — |
| ADR-003 | OpenAI-compatible model gateway (amended: Realtime API carve-out) | Accepted | — |
| ADR-004 | Task-based model routing tiers (amended: T4 voice tier) | Accepted | — |
| ADR-005 | LLM few-shot intent classifier replacing regex tier | Accepted | — |
| ADR-006 | Schema-enforced structured outputs | Accepted | — |
| ADR-007 | Evidence-linked feedback with deterministic quote validation | Accepted | — |
| ADR-008 | Postgres + pgvector as single datastore | Accepted | — |
| ADR-009 | Per-call model observability ledger | Accepted | — |
| ADR-010 | Golden-set evaluation harness with prompt versioning | Accepted | — |
| ADR-011 | Live voice via OpenAI Realtime API (WebRTC) | **Accepted** | **P0** |
| ADR-012 | Single-container deployment | Accepted | — |
| ADR-013 | Dual-channel streaming (SSE + WebRTC) | Accepted (amended) | P0 |
| ADR-014 | Intelligent turn-taking with VAD + turn-key controls | Accepted | P0 (PTT) / P1 (VAD+barge-in) |
| ADR-015 | Human-like response engine (prosody, pacing, personality) | Accepted | P1 |
| ADR-016 | Configurable interviewer personas & session presets | Accepted | P1 |
| ADR-017 | Interview session state machine with error recovery | Accepted | P0 |
| ADR-018 | Real-time transcription with voice-first, text-fallback | Accepted | P0 |
| ADR-019 | Live coaching signals & pressure simulation | Accepted | P2 |
| ADR-020 | Session recording, playback & post-mortem analytics | Accepted | P2 |

---

## Phase Delivery Plan

Each phase is independently shippable and demoable.

### P0 — Voice MVP (+2 weeks from text MVP)
**Goal:** A working voice interview, end-to-end, with push-to-talk.

| Ticket | ADR | Description | Estimate |
|--------|-----|-------------|----------|
| P0-01 | 011 | WebRTC signaling: Electron ↔ OpenAI Realtime API SDP negotiation | 2d |
| P0-02 | 011 | Mic capture via `getUserMedia()` + audio permission flow | 1d |
| P0-03 | 011 | Bidirectional audio stream with `gpt-realtime-2` | 2d |
| P0-04 | 011 | Fallback path: local Whisper STT + Piper TTS when Realtime API unavailable | 2d |
| P0-05 | 013 | Dual-channel wiring: SSE for metadata/eval, WebRTC for audio | 1d |
| P0-06 | 014 | Push-to-talk mode: spacebar hold → speak → release → turn end | 1d |
| P0-07 | 017 | State machine: LOBBY → INTRO → QA_LOOP → WRAP_UP → DEBRIEF → ENDED (8 states + ERROR_RECOVERY) | 2d |
| P0-08 | 017 | Error recovery: connection drop → reconnect → text fallback | 1d |
| P0-09 | 018 | Real-time transcript display with speaker labels | 1d |
| P0-10 | 018 | Transcript persistence to Postgres (voice_transcripts table) | 0.5d |
| P0-11 | — | LOBBY mic-check UI + consent flow | 0.5d |
| P0-12 | — | Integration testing: full voice session end-to-end | 1d |
| | | **P0 Total** | **~15d** |

### P1 — Human Feel (+2 weeks from P0)
**Goal:** The interviewer feels like a real person with personality and natural conversation flow.

| Ticket | ADR | Description | Estimate |
|--------|-----|-------------|----------|
| P1-01 | 014 | VAD mode: configurable `silence_duration_ms` + `threshold` tuning | 1d |
| P1-02 | 014 | Barge-in: candidate interrupts interviewer → graceful audio truncation | 1d |
| P1-03 | 014 | Thinking-time config: extend silence tolerance (5–60s) per session settings | 0.5d |
| P1-04 | 015 | Voice selection: map persona → OpenAI voice (alloy/echo/fable/onyx/nova/shimmer) | 0.5d |
| P1-05 | 015 | Pacing engine: deliberate 500ms–2s pause before follow-ups | 0.5d |
| P1-06 | 015 | Personality system prompts: communication style, probing depth, encouragement level | 1d |
| P1-07 | 015 | Phase-aware prosody: casual intro tone vs. deep-dive probing tone via prompt modulation | 1d |
| P1-08 | 016 | Persona data model: dimensions (company culture, seniority, personality) stored as versioned JSON | 1d |
| P1-09 | 016 | Session presets: 4 built-in presets (Big Tech System Design, Leadership Behavioral, Startup Deep-Dive, Warmup) | 1d |
| P1-10 | 016 | Custom preset builder UI in Electron | 2d |
| P1-11 | 016 | Preset persistence: Postgres `presets` table + `presets/` directory for defaults | 0.5d |
| P1-12 | — | Integration testing: persona-driven voice sessions with varied presets | 1d |
| | | **P1 Total** | **~11.5d** |

### P2 — Polish & Analytics (+2–3 weeks from P1)
**Goal:** Coaching intelligence, session recording, and self-improvement analytics.

| Ticket | ADR | Description | Estimate |
|--------|-----|-------------|----------|
| P2-01 | 014 | Manual-tap turn mode (third turn-key option) | 0.5d |
| P2-02 | 015 | Backchannel injection: client-side "mm-hmm" clips on heuristic timer (experimental) | 2d |
| P2-03 | 019 | Filler word detector: streaming transcript → regex + frequency counter | 1d |
| P2-04 | 019 | Speaking pace gauge: WPM calculation from transcript timestamps | 0.5d |
| P2-05 | 019 | Structure detector: flag answers lacking STAR/structured format via T1 classifier | 1d |
| P2-06 | 019 | Pressure simulation prompts: pushback, uncomfortable silences, time pressure | 1d |
| P2-07 | 019 | Post-question difficulty adjustment: evaluation score → next question difficulty | 1d |
| P2-08 | 020 | Audio recording: save WebRTC audio stream to local encrypted files | 1d |
| P2-09 | 020 | Session event log: state machine transitions + coaching signals as JSON timeline | 0.5d |
| P2-10 | 020 | Playback UI: audio player synced with transcript highlighting | 3d |
| P2-11 | 020 | Post-mortem report: per-question scores + voice analytics + trend comparison | 2d |
| P2-12 | 020 | "Hiring recommendation" summary: T3 model generates interviewer-perspective verdict | 0.5d |
| P2-13 | — | End-to-end regression testing across all three phases | 2d |
| | | **P2 Total** | **~16d** |

**Grand total: ~42.5 working days (~8.5 weeks) across all three phases.**

---

## ADR-001: Modular monolith backend

**Status:** Accepted

**Context**
- Solo developer building a portfolio project on a 4-week timeline.
- The system has distinct concerns (sessions, classification, evaluation, routing, analytics) but no independent scaling or team-ownership requirements.
- Streaming responses and async evaluation jobs are required.

**Decision**
Build a single FastAPI application as a modular monolith with enforced internal module boundaries: `sessions/`, `classification/`, `evaluation/`, `routing/`, `analytics/`, `voice/`. Modules communicate through Python interfaces, not shared database tables.

**v2 amendment:** Added `voice/` module for WebRTC signaling, transcript management, and state machine orchestration. Note: in voice sessions, the Electron client connects directly to OpenAI Realtime API for audio — the `voice/` module handles orchestration, not audio transport.

**Alternatives considered**
- Microservices: operational overhead (service discovery, distributed tracing, multiple deploys) unjustified for one developer and one user-facing flow.
- Serverless functions: cold starts hurt the interactive interview loop; streaming support is awkward; local dev parity is poor.

**Consequences**
- Positive: one deployable, one local dev command, trivial refactoring across module lines, easy to demo.
- Negative: module discipline is by convention only; boundaries must be defended in code review (import-linter or equivalent).
- Forward-compatible: any module (most likely `evaluation/` or `voice/`) can be extracted into a worker later because boundaries are explicit.

---

## ADR-002: Reuse Electron shell for v1 frontend

**Status:** Accepted

**Context**
- An Electron application already exists with interview-session UI and the three-tier intent classifier.
- Rebuilding a web frontend would consume a significant fraction of the timeline without differentiating the portfolio.

**Decision**
Keep the existing Electron app as the v1 client. It calls the FastAPI backend over HTTP/SSE, and connects directly to OpenAI Realtime API via WebRTC for voice sessions. A web frontend is deferred.

**v2 amendment:** Electron now has a dual data path:
- **Electron ↔ FastAPI backend** (HTTP/SSE): session management, evaluation, analytics, state machine commands
- **Electron ↔ OpenAI Realtime API** (WebRTC): bidirectional audio stream

**Alternatives considered**
- Next.js web-first: better for sharing a demo link, but duplicates existing UI work.
- Terminal client: fastest, but weak as a portfolio artifact.

**Consequences**
- Positive: MVP timeline protected; existing session UI and classifier integration carry over; Electron's `getUserMedia()` provides reliable mic access.
- Negative: demo requires installing a desktop app; a read-only web session-viewer may be added later to mitigate.

---

## ADR-003: OpenAI-compatible model gateway

**Status:** Accepted (amended v2)

**Context**
- The product uses multiple model providers with different strengths and prices.
- Provider SDKs differ; hard-coding one provider couples the product to its pricing and availability.
- Prior research exists on AI gateways (e.g., Cloudflare AI Gateway) exposing a single OpenAI-compatible endpoint over multiple provider keys.

**Decision**
All **text-based** model traffic goes through an OpenAI-compatible gateway (Cloudflare AI Gateway or self-hosted LiteLLM proxy). The application holds one gateway key; the gateway holds provider keys. Per-task routing is expressed as gateway model aliases (e.g., `ipc-classify`, `ipc-generate`, `ipc-evaluate`).

**v2 amendment — Realtime API carve-out:**
The OpenAI Realtime API uses WebRTC, not REST — it cannot route through the text gateway. Voice session traffic bypasses the gateway entirely. Cost attribution for voice sessions uses the `model_calls` ledger (ADR-009) populated from Realtime API session event callbacks (`session.created`, `session.updated`, `response.done`). The gateway handles T1/T2/T3 text calls; voice is effectively a T4 tier managed separately.

**Alternatives considered**
- Direct per-provider SDKs in app code: fastest to start, but routing, fallback, and key rotation become application concerns.
- Fully custom in-app router: maximum control, but rebuilds solved problems (retries, rate limits, caching).

**Consequences**
- Positive: provider swaps are config changes for text tiers; caching and rate limiting at the edge; clean cost attribution per alias.
- Negative: voice sessions require separate key management and cost tracking; two billing pipelines (gateway + Realtime API direct) must reconcile in the ledger.

---

## ADR-004: Task-based model routing tiers

**Status:** Accepted (amended v2)

**Context**
- Token budget is finite; tasks differ sharply in required capability.
- Classification is a narrow, high-frequency task; evaluation is a low-frequency, high-stakes reasoning task.

**Decision**
Four routing tiers, defined in versioned config:

| Tier | Tasks | Model class | Est. cost/call | Phase |
|------|-------|-------------|----------------|-------|
| T1 | Intent classification, transcript cleanup | Cheapest API model or local model (Ollama/MLX on M2 Max) | ~300 tokens, ~$0.001 | v1 |
| T2 | Follow-up question generation, session summary | Mid-tier (DeepSeek Flash / GLM class) | ~600–1k tokens, ~$0.005 | v1 |
| T3 | Answer evaluation, system-design critique | Premium reasoning (Sonnet / GPT / DeepSeek Pro class) | ~3–4k tokens, ~$0.04 | v1 |
| **T4** | **Live voice conversation (speech-in/speech-out)** | **OpenAI `gpt-realtime-2` via Realtime API** | **~$0.30/min blended** | **P0** |

**Cost budget per session:**

| Session type | Duration | T4 cost | T1–T3 cost | Total est. |
|-------------|----------|---------|------------|------------|
| Quick warmup | 15 min | $4.50 | $0.50 | **~$5.00** |
| Standard mock | 30 min | $9.00 | $1.00 | **~$10.00** |
| Full simulation | 45 min | $13.50 | $1.50 | **~$15.00** |
| Practice mode (local fallback) | any | $0.00 | $1.00 | **~$1.00** |

**Hard limits:** Sessions are capped at 60 minutes. A cost warning is displayed at 30 minutes. Practice mode (local Whisper + Piper TTS) is the default for unlimited practice; T4 Realtime API is reserved for "Exam Mode" sessions.

Target: ≤20k tokens per 10-question text session (~70% reduction vs. all-premium routing).

**Alternatives considered**
- Single premium model for everything: simplest, ~3–4x the cost, no routing story to show.
- Single cheap model: unacceptable evaluation quality, which is the product's core value.
- Realtime API for all sessions: prohibitively expensive for daily practice.

**Consequences**
- Positive: cost profile scales with usage; the routing table itself is a portfolio artifact; practice mode enables unlimited iteration.
- Negative: quality regressions can hide in tier changes; mitigated by the harness in ADR-010; T4 cost requires explicit user acknowledgment before session start.

---

## ADR-005: LLM few-shot intent classifier replacing the regex tier

**Status:** Accepted

**Context**
- The existing three-tier classifier (regex → zero-shot MobileBERT → message statistics) underperforms: the regex tier fails to reliably distinguish system-design questions (e.g., "design a rate limiter"), behavioral questions, and project deep-dive questions.
- Misclassification routes answers to the wrong rubric, corrupting downstream evaluation.

**Decision**
Replace the regex tier with a few-shot prompted T1 model returning `{label, confidence}`. Log every classification with the raw question text. When ~500 labeled examples accumulate, distill to a small local model (fine-tuned classifier or local LLM) and demote the API call to a fallback for low-confidence cases.

**v2 note:** In voice sessions, classification runs on the transcribed question text extracted from the Realtime API transcript — the same pipeline, just different input source.

**Alternatives considered**
- Continue patching regex: demonstrated dead end; rule coverage grows without bound.
- Immediately fine-tune MobileBERT: no labeled dataset exists yet; fine-tuning on synthetic-only labels risks baking in current errors.
- Embedding-similarity classifier: viable, but few-shot LLM gives better cold-start accuracy and produces the training data needed for any distilled successor.

**Consequences**
- Positive: immediate accuracy lift; creates a data flywheel (every session improves the future local model); distillation milestone is a strong resume bullet.
- Negative: small per-turn token cost until distillation; classification latency adds ~200–400ms (masked by running it while the user begins reading the question).

---

## ADR-006: Schema-enforced structured outputs

**Status:** Accepted

**Context**
- Evaluation results must be machine-readable for scoring, storage, and analytics.
- Free-text LLM output with regex parsing is brittle and fails silently.

**Decision**
All model calls that produce data use JSON-schema enforcement (provider `response_format` / tool-calling, normalized through the gateway). No prose parsing anywhere in the pipeline. Schemas live in the repo under `schemas/` and are versioned alongside prompts.

Core evaluation schema:

```json
{
  "type": "object",
  "properties": {
    "dimensions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "dimension": {"type": "string"},
          "score": {"type": "integer", "minimum": 1, "maximum": 5},
          "evidence_quote": {"type": ["string", "null"]},
          "gap": {"type": "string"},
          "suggestion": {"type": "string"}
        },
        "required": ["dimension", "score", "evidence_quote", "gap", "suggestion"]
      }
    },
    "overall_summary": {"type": "string"}
  },
  "required": ["dimensions", "overall_summary"]
}
```

**v2 addition — voice analytics schema (P2):**

```json
{
  "type": "object",
  "properties": {
    "filler_count": {"type": "integer"},
    "filler_words": {"type": "array", "items": {"type": "string"}},
    "avg_wpm": {"type": "number"},
    "silence_ratio": {"type": "number", "minimum": 0, "maximum": 1},
    "structured_answer": {"type": "boolean"},
    "confidence_signals": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["filler_count", "avg_wpm", "silence_ratio", "structured_answer"]
}
```

**Alternatives considered**
- Prompt-pleaded JSON with retry-on-parse-error: cheaper per call, but failure handling becomes probabilistic.
- YAML intermediate format: marginally fewer tokens, worse validation tooling.

**Consequences**
- Positive: pipeline failures become explicit and retryable; schemas double as API documentation.
- Negative: schema support varies across providers; the gateway must normalize, and T3 model selection is constrained to providers with reliable schema adherence.

---

## ADR-007: Evidence-linked feedback with deterministic quote validation

**Status:** Accepted

**Context**
- Generic LLM feedback ("great answer, consider adding metrics") is the failure mode of every existing tool in this space.
- LLMs hallucinate quotes; feedback citing words the candidate never said is worse than no citation.

**Decision**
Every dimension score must include either a verbatim `evidence_quote` from the transcript or an explicit null with a `gap` statement describing the absent signal. After the model responds, a deterministic validator checks each quote as a normalized substring of the transcript. On failure: retry once with the validation error appended; on second failure, persist with `evidence_status: unverified` and exclude from coaching display.

**v2 note:** In voice sessions, evidence validation runs against the final corrected transcript (ADR-018). Transcript accuracy directly affects evidence validation accuracy — this is an explicit coupling.

**Alternatives considered**
- Trust the model: unacceptable trust risk for the product's core differentiator.
- Second LLM as quote validator: spends tokens to check what a substring match checks for free; LLM validators also hallucinate.

**Consequences**
- Positive: feedback is auditable and demo-able; deterministic validation is a distinctive engineering talking point (LLM output verified without LLM calls).
- Negative: ~1–2% of evaluations consume a retry; quote normalization (whitespace, punctuation) needs care to avoid false rejections; voice transcription errors may increase the false rejection rate (~5% estimated for voice sessions — acceptable with post-session correction).

---

## ADR-008: Postgres + pgvector as single datastore

**Status:** Accepted

**Context**
- Data is predominantly relational: sessions, turns, questions, rubrics, evaluations, model calls.
- The question bank needs semantic retrieval ("find similar system-design questions").

**Decision**
Postgres 16 with pgvector. One database for relational data and embeddings. No separate vector store.

**v2 additions — new tables for voice features:**

| Table | Purpose | Phase |
|-------|---------|-------|
| `voice_sessions` | WebRTC session metadata, connection state, Realtime API session ID | P0 |
| `voice_transcripts` | Per-turn transcript segments with speaker labels, timestamps, confidence | P0 |
| `transcript_corrections` | User-submitted corrections to transcribed text | P0 |
| `interviewer_personas` | Persona configs (personality, voice, system prompt, probing style) | P1 |
| `session_presets` | Pre-built and custom session configurations | P1 |
| `coaching_events` | Real-time coaching signals (fillers, pace, structure flags) per turn | P2 |
| `session_recordings` | Recording metadata, file paths, encryption keys | P2 |

**Alternatives considered**
- SQLite (local-first): attractive for a desktop app, but complicates the future web deployment and concurrent writes.
- Dedicated vector DB (Qdrant/Weaviate): operationally heavier; unnecessary at question-bank scale (hundreds to low thousands of vectors).

**Consequences**
- Positive: one backup story, one connection pool, transactional consistency between sessions and their evaluations.
- Negative: pgvector query patterns differ from dedicated stores; acceptable at this scale, revisitable if the question bank grows past ~100k entries.

---

## ADR-009: Per-call model observability ledger

**Status:** Accepted

**Context**
- Cost attribution, routing-tier tuning, classifier distillation, and the evaluation harness all need the same underlying data: what was called, with what, and what happened.

**Decision**
Every model call is written synchronously to a `model_calls` table:

| Column | Purpose |
|--------|---------|
| `id`, `session_id`, `turn_id` | Correlation |
| `task_type` | classify / generate / evaluate / summarize / **voice_conversation** |
| `model_alias`, `provider_model` | Routing analysis |
| `prompt_version` | Harness regression tracking (ADR-010) |
| `tokens_in`, `tokens_out`, `latency_ms`, `cost_usd` | Cost dashboard |
| `request_hash`, `response_json` | Distillation dataset, debugging |
| **`transport`** | **gateway / realtime_api** (v2: distinguishes text vs. voice calls) |
| **`audio_duration_seconds`** | **Duration of voice segment (null for text calls)** |

**v2 amendment:** Voice sessions populate the ledger from Realtime API session event callbacks (`response.done` events contain token counts and timing). The `transport` column enables cost reconciliation between gateway-routed text calls and direct Realtime API voice calls.

**Alternatives considered**
- Gateway analytics only: loses application-level correlation (session, turn, prompt version).
- Sampled logging: cheaper, but the full ledger is the distillation dataset — sampling destroys it.

**Consequences**
- Positive: the cost dashboard, eval harness, and classifier distillation all read from one table; "every model call is ledgered" is a strong system-design interview answer; voice costs are tracked alongside text costs.
- Negative: one synchronous insert per call (negligible); response payloads grow storage (~GBs over heavy use — retention policy: keep responses 90 days, keep aggregates forever). Audio recordings stored separately (ADR-020), not in the ledger.

---

## ADR-010: Golden-set evaluation harness with prompt versioning

**Status:** Accepted

**Context**
- Prompt and model-tier changes are the primary development activity, and each can silently regress feedback quality.
- "It looked good when I tried it" is not a regression strategy.

**Decision**
Maintain a golden set of 30–50 question/answer pairs with hand-written scores and expected evidence spans. Every prompt version and every routing-tier change runs the harness in CI-ish fashion (a `make eval` target). Tracked metrics: score agreement with human labels (mean absolute error and Cohen's kappa), evidence-quote validity rate, p50/p95 latency, cost per evaluation. Prompts are stored as versioned files in `prompts/`; `prompt_version` is stamped on every ledger row (ADR-009).

**v2 addition:** The golden set includes 10 voice-transcribed answers (captured from real voice sessions) to test evaluation robustness against transcription artifacts (stutters, partial words, missing punctuation).

**Alternatives considered**
- Manual spot-checking: no regression detection, no numbers for the portfolio.
- Hosted eval platform (Braintrust, LangSmith, etc.): good tools, but building the harness is itself the portfolio differentiator and keeps data local.

**Consequences**
- Positive: prompt engineering becomes measurable; the eval report (agreement, cost, latency per version) is a publishable artifact.
- Negative: 30–50 hand-labeled examples is real upfront effort (~1 weekend); golden set must grow as new question types are added.

---

## ADR-011: Live voice via OpenAI Realtime API (WebRTC)

**Status:** Accepted | **Phase:** P0

**Context**
- Spoken answers are the realistic interview modality — no real interview is conducted over text.
- The OpenAI Realtime API (August 2026) provides production-ready speech-in/speech-out with `gpt-realtime-2` (GPT-5-class reasoning), built-in VAD, and WebRTC transport with <800ms voice-to-voice latency.
- Local hardware (M2 Max) can run Whisper and local TTS for cost-free practice sessions.
- The existing text pipeline (ADR-005 through ADR-007) must continue working on voice-generated transcripts.

**Decision**
Voice sessions use the OpenAI Realtime API over WebRTC as the primary speech path. The Electron client establishes a direct WebRTC peer connection to OpenAI — the FastAPI backend does not proxy audio.

**Architecture (split-brain by design):**

```
┌─────────────────────┐       WebRTC (audio)        ┌──────────────────────┐
│   Electron Client   │ ◄═══════════════════════════►│  OpenAI Realtime API │
│                     │                              │  (gpt-realtime-2)    │
│  - getUserMedia()   │       HTTP/SSE (data)        ├──────────────────────┘
│  - WebRTC peer conn │ ◄──────────────────────────► │
│  - Audio playback   │                              │
│  - Turn-key UI      │       ┌──────────────────┐   │
│  - Transcript view  │ ◄────►│  FastAPI Backend  │   │
└─────────────────────┘       │                  │   │
                              │  - voice/ module │   │
                              │  - sessions/     │   │
                              │  - evaluation/   │   │
                              │  - State machine │   │
                              └──────┬───────────┘
                                     │
                              ┌──────▼───────────┐
                              │    Postgres       │
                              │  (+ pgvector)     │
                              └──────────────────┘
```

**Session initialization flow:**
1. User selects interview settings in LOBBY (persona, question type, mode)
2. Backend generates a Realtime API session config (system prompt, voice, tools, VAD settings)
3. Backend calls OpenAI `/v1/realtime/sessions` to get an ephemeral client token
4. Ephemeral token is sent to Electron via SSE
5. Electron uses token to establish WebRTC peer connection directly with OpenAI
6. Audio flows bidirectionally; Realtime API events (`response.audio_transcript.delta`, `conversation.item.created`) are forwarded to backend via SSE for logging

**Fallback path (Practice Mode):**
When the Realtime API is unavailable or user selects "Practice Mode" to avoid costs:
- **STT:** `faster-whisper` running locally on M2 Max (via whisper.cpp / MLX)
- **TTS:** Piper TTS (local, open-source, zero cost) — not ElevenLabs (which is cloud, not truly local)
- **LLM:** T2/T3 models via gateway for response generation
- **Latency:** ~1.5–2.5s (acceptable for practice, not for exam simulation)

**Latency budget (Exam Mode — Realtime API):**

| Segment | Target | Notes |
|---------|--------|-------|
| Mic → WebRTC encode | ~50ms | Opus codec, handled by browser |
| Network to OpenAI | ~100ms | US data centers |
| Model inference | ~400ms | gpt-realtime-2 streaming |
| Audio decode + playback | ~50ms | WebRTC jitter buffer |
| **Total voice-to-voice** | **<800ms** | First audio byte; full response streams |

**Cost controls:**
- Practice Mode (local) is the default — $0 audio cost
- Exam Mode requires explicit opt-in with cost estimate displayed
- Sessions hard-capped at 60 minutes
- Warning notification at 30 minutes
- Per-session cost displayed live in the UI (updated from ledger events)

**Alternatives considered**
- Whisper API (cloud STT) + ElevenLabs (cloud TTS): per-minute cost on both sides; higher latency from chaining two API calls; no native turn-taking.
- Browser/Electron Web Speech API: free but accuracy and punctuation are poor for technical vocabulary ("idempotency", "Kubernetes", "CAP theorem").
- Local-only (Whisper + Piper + local LLM): zero cost but latency is 2–5s and response quality doesn't match Realtime API's native audio reasoning.
- ElevenLabs Conversational AI: excellent turn-taking, but locks into ElevenLabs ecosystem for both voice and orchestration; less control over the LLM layer.

**Consequences**
- Positive: sub-second latency in Exam Mode; natural conversation feel; the Realtime API handles echo cancellation, VAD, and audio encoding; Practice Mode enables unlimited free iteration.
- Negative: Exam Mode is expensive (~$0.30/min blended); requires internet; the split-brain architecture (Electron ↔ OpenAI for audio, Electron ↔ Backend for data) adds complexity; Realtime API is OpenAI-only (no gateway abstraction).

---

## ADR-012: Single-container deployment

**Status:** Accepted

**Context**
- Portfolio demo traffic is near zero; availability requirements are "the link works during an interview."
- Deployment targets previously researched: GCP, DigitalOcean, Heroku-class platforms.

**Decision**
One Docker image (FastAPI + worker in-process) deployed to a managed container platform (DigitalOcean App Platform or GCP Cloud Run), with managed Postgres. The gateway and local models remain external dependencies.

**v2 note:** The backend container does NOT handle audio streaming — that's direct Electron ↔ OpenAI. The container handles session orchestration, evaluation, and state machine management. This keeps the deployment simple even with voice features.

**Alternatives considered**
- Kubernetes: resume buzzword, operationally absurd for one container.
- Multi-tier serverless: conflicts with ADR-001 and SSE streaming (ADR-013).

**Consequences**
- Positive: deploys in minutes; ~$10–25/month; the Dockerfile and compose setup are reviewable artifacts.
- Negative: no HA; cold-start risk on scale-to-zero platforms — pin minimum instances to 1 during interview season.

---

## ADR-013: Dual-channel streaming (SSE + WebRTC)

**Status:** Accepted (amended v2) | **Phase:** P0

**Context**
- Evaluation feedback and generated questions should stream token-by-token for perceived responsiveness.
- The data flow for text sessions is overwhelmingly server→client; the client sends discrete submissions, not a stream.
- Voice sessions introduce bidirectional audio that SSE cannot handle.

**Decision**
Two streaming channels, serving different purposes:

| Channel | Direction | Content | Used by |
|---------|-----------|---------|---------|
| **SSE** | Server → Client | Token-streamed text (eval feedback, questions, summaries), session metadata, state machine transitions, coaching signals | All sessions |
| **WebRTC** | Bidirectional | Audio (speech-in/speech-out), Realtime API events | Voice sessions only |

Text-only sessions use SSE exclusively (unchanged from v1). Voice sessions use both channels simultaneously: WebRTC for audio, SSE for everything else.

Plain POST endpoints remain for submissions and commands (start session, submit answer, change settings, end session).

**Alternatives considered**
- WebSockets for everything: viable, but SSE is simpler for the server→client text stream and is already implemented; adding WebSockets alongside WebRTC adds unnecessary complexity.
- WebRTC data channels for metadata: possible, but couples session data to the audio connection lifecycle — if WebRTC drops, you lose both audio AND session control.
- No streaming (poll for completion): evaluation takes 5–15s on T3 models; unstreamed waits feel broken.

**Consequences**
- Positive: clean separation of concerns (audio vs. data); SSE survives WebRTC disconnects; text-mode sessions are unchanged; both channels work through standard proxies.
- Negative: two concurrent connection types to manage in the Electron client; reconnection logic needed for both independently.

---

## ADR-014: Intelligent turn-taking with VAD + turn-key controls

**Status:** Accepted | **Phase:** P0 (PTT) → P1 (VAD + barge-in) → P2 (manual tap)

**Context**
- Natural conversation requires knowing when one party has finished speaking and the other should respond.
- Different users have different comfort levels: some want full control (push-to-talk), others want natural flow (VAD-based auto-detection).
- Interview-specific challenge: candidates need thinking time — standard VAD treats 2 seconds of silence as turn-end, but a candidate may need 15–30 seconds to think before answering a system-design question.

**Decision**
Three turn-taking modes, delivered incrementally across phases:

### P0: Push-to-Talk (PTT)
- Candidate holds **spacebar** (keyboard) or a **mic button** (UI) to speak
- Release signals turn end; system immediately begins processing/responding
- Interviewer audio plays automatically; no PTT needed for interviewer
- Simplest to implement; no VAD tuning required; zero ambiguity about turn boundaries
- Maps to Realtime API `input_audio_transcription` with manual `conversation.item.create` on release

### P1: Auto (VAD-based)
- OpenAI Realtime API's server-side VAD with configurable parameters:
  - `silence_duration_ms`: default 1500ms, configurable 500–5000ms per session
  - `threshold`: sensitivity (0.0–1.0), default 0.5
  - `prefix_padding_ms`: audio before speech detection to keep, default 300ms
- **Thinking-time override**: When in `CANDIDATE_ANSWERING` state, silence tolerance extends to a configurable maximum (5–60s, default 15s). A "still thinking" indicator is shown to distinguish intentional silence from frozen state
- **Barge-in (interruption)**: If candidate speaks while interviewer audio is playing, the Realtime API detects speech and can truncate the current response. Backend receives `input_audio_buffer.speech_started` event and transitions state machine accordingly

### P2: Manual Tap
- Candidate taps a "Done" button in the UI to explicitly yield the turn
- Useful for candidates who want VAD-like listening but explicit control over when the interviewer responds
- Combines with VAD: system listens via VAD but waits for the tap to confirm turn end

**Alternatives considered**
- VAD-only with no manual modes: alienates users who want control; VAD misfire (false turn-end mid-pause) is the #1 complaint in voice AI products.
- Client-side VAD (e.g., Silero VAD in browser): adds latency and complexity; OpenAI's server-side VAD is integrated with the model and more accurate.
- Fixed turn duration: unnatural; questions have wildly different expected answer lengths.

**Consequences**
- Positive: users choose their comfort level; PTT in P0 eliminates the hardest UX problem (false turn-ends) while voice functionality ships; VAD in P1 adds polish.
- Negative: three modes means three code paths to test; VAD parameter tuning requires user testing; barge-in behavior may feel jarring if not smoothed with fade-out on truncated interviewer audio.

---

## ADR-015: Human-like response engine (prosody, pacing, personality)

**Status:** Accepted | **Phase:** P1 (core) → P2 (backchannels)

**Context**
- A robotic, monotone interviewer defeats the purpose of practice — candidates need to practice with something that *feels* like a person.
- The OpenAI Realtime API supports multiple voice presets, system-prompt-driven personality, and the model naturally varies prosody based on content and instruction.
- Backchannels ("mm-hmm", "interesting") during candidate speech are desirable but technically complex — they require simultaneous listening and speaking.

**Decision**

### P1: Core human-like behavior

**Voice selection:** Each persona (ADR-016) maps to an OpenAI Realtime API voice:

| Persona style | Voice | Rationale |
|--------------|-------|-----------|
| Warm / supportive | `nova` or `shimmer` | Approachable, encouraging tone |
| Neutral / professional | `alloy` | Clean, balanced |
| Formal / tough | `onyx` or `echo` | Authoritative, measured |

**Pacing engine:**
- After candidate finishes speaking (turn-end detected), the system inserts a deliberate pause of **500ms–2000ms** before the interviewer responds. This mimics a real interviewer considering the answer.
- Pause duration varies by context:
  - After a strong answer: shorter pause (500ms) + "That's a good point..." 
  - After a weak answer: longer pause (1500ms) + "Hmm, let me ask you..."
  - After a complex answer: medium pause (1000ms) + "Okay, so you're saying..."
- Implemented via `response.create` timing control in the Realtime API session

**Personality system prompts:**
Each persona has a detailed system prompt injected into the Realtime API session config:

```
You are a senior software engineer at a large technology company conducting 
a technical interview. Your communication style is [warm and encouraging / 
neutral and professional / direct and challenging]. 

When the candidate gives a strong answer, acknowledge it briefly before 
moving to the next question. When the candidate gives a weak answer, ask 
one targeted follow-up to help them improve. When the candidate is clearly 
stuck, give a small hint and note that you're doing so.

Speak naturally — use contractions, vary your sentence length, and pause 
briefly between thoughts. Never list things in a numbered format when 
speaking. Never say "as an AI" or acknowledge that you are not human.
```

**Phase-aware tone:** The system prompt includes interview-phase context injected by the state machine:
- INTRO phase: casual, welcoming
- QUESTION_ASKED: clear, measured
- FOLLOW_UP: probing, curious
- WRAP_UP: warm, closing
- DEBRIEF: constructive, honest

### P2: Backchannels (experimental)

- Client-side playback of pre-recorded backchannel clips ("mm-hmm.wav", "okay.wav", "interesting.wav") triggered on a heuristic timer:
  - Play a backchannel after 8–15 seconds of continuous candidate speech
  - Randomize selection and timing to avoid repetition
  - Volume lower than interviewer speech (30–50% of normal)
- These are NOT generated by the Realtime API — they're local audio overlays
- Gated behind a feature flag; disabled by default until tested with real users

**Alternatives considered**
- Realtime API native backchannels: the model would need to both listen and speak, which conflicts with current turn-taking architecture; may cause echo/feedback loops.
- ElevenLabs voice cloning for custom interviewer voices: higher quality voices, but adds another API dependency and per-minute cost; deferred to future consideration.
- No prosody control (rely on model defaults): the model is reasonably natural by default, but without phase-aware prompting, it sounds the same in intro and deep-dive, which breaks immersion.

**Consequences**
- Positive: interviews feel significantly more natural; voice + personality creates memorable demo experiences; system prompt control means persona behavior is tunable without code changes.
- Negative: prosody is ultimately model-controlled — some variance is unpredictable; backchannel timing is heuristic-based and may feel robotic if poorly tuned; voice selection is limited to OpenAI's preset options (6 voices).

---

## ADR-016: Configurable interviewer personas & session presets

**Status:** Accepted | **Phase:** P1

**Context**
- Different companies and interview formats require different interviewer behaviors.
- Candidates want to practice for specific targets (e.g., a Google system-design round vs. an Amazon behavioral round).
- A preset system reduces setup friction while allowing power users to customize deeply.

**Decision**

### Persona dimensions

Each persona is defined by three independent axes:

| Dimension | Options | Effect |
|-----------|---------|--------|
| **Company culture** | big-tech-formal, startup-casual, enterprise-structured | Affects question style, formality, time management |
| **Seniority level** | junior-screen, mid-level, senior-bar-raiser, staff-plus, vp-level | Affects question depth, expected answer sophistication, follow-up intensity |
| **Personality** | supportive-mentor, neutral-professional, tough-griller, poker-face | Affects system prompt tone, feedback style, encouragement level |

### Session presets

Pre-built configurations combining persona + question type + difficulty + duration:

| Preset name | Culture | Seniority | Personality | Type | Duration |
|------------|---------|-----------|-------------|------|----------|
| Big Tech Senior System Design | big-tech-formal | senior-bar-raiser | neutral-professional | system-design | 45 min |
| Leadership Behavioral Round | big-tech-formal | senior-bar-raiser | tough-griller | behavioral | 30 min |
| Startup Technical Deep-Dive | startup-casual | staff-plus | supportive-mentor | technical | 60 min |
| Quick Behavioral Warmup | startup-casual | mid-level | supportive-mentor | behavioral | 15 min |

### Custom preset builder

Users can:
1. Select persona dimensions independently
2. Choose question categories (system-design, behavioral, coding-conceptual, project-deep-dive)
3. Set time limit (15–90 minutes)
4. Set question count (3–15)
5. Set max follow-up depth per question (0–5)
6. Choose difficulty curve (fixed, escalating, random)
7. Toggle coaching signals (ADR-019) on/off
8. Choose turn-taking mode (PTT, VAD, manual)
9. Choose session mode (Exam / Practice)

### Storage

- **Default presets:** Versioned JSON files in `presets/` directory, shipped with the app
- **Custom presets:** Stored in Postgres `session_presets` table, associated with user profile
- **Persona configs:** Stored in Postgres `interviewer_personas` table; include the full system prompt, voice selection, follow-up rules, and pacing parameters

### Preset schema

```json
{
  "type": "object",
  "properties": {
    "name": {"type": "string"},
    "version": {"type": "integer"},
    "persona": {
      "type": "object",
      "properties": {
        "culture": {"type": "string", "enum": ["big-tech-formal", "startup-casual", "enterprise-structured"]},
        "seniority": {"type": "string", "enum": ["junior-screen", "mid-level", "senior-bar-raiser", "staff-plus", "vp-level"]},
        "personality": {"type": "string", "enum": ["supportive-mentor", "neutral-professional", "tough-griller", "poker-face"]}
      }
    },
    "session": {
      "type": "object",
      "properties": {
        "question_types": {"type": "array", "items": {"type": "string"}},
        "duration_minutes": {"type": "integer", "minimum": 15, "maximum": 90},
        "question_count": {"type": "integer", "minimum": 3, "maximum": 15},
        "max_followup_depth": {"type": "integer", "minimum": 0, "maximum": 5},
        "difficulty_curve": {"type": "string", "enum": ["fixed", "escalating", "random"]},
        "turn_taking_mode": {"type": "string", "enum": ["ptt", "vad", "manual"]},
        "session_mode": {"type": "string", "enum": ["exam", "practice"]},
        "coaching_signals_enabled": {"type": "boolean"}
      }
    }
  },
  "required": ["name", "version", "persona", "session"]
}
```

**Alternatives considered**
- Hardcoded interview types: fastest, but doesn't let candidates practice for their specific target.
- Free-form text description of desired interviewer: too much variance; structured dimensions are more reliable and testable.
- Company-name-branded presets ("Google L5", "Amazon Bar Raiser"): trademark risk; generic labels with customizable fields are safer.

**Consequences**
- Positive: candidates can practice for exact target scenarios; presets reduce setup time to one click; the customization system is a portfolio-differentiating feature.
- Negative: more presets = more testing surface; persona quality is bounded by system prompt engineering; the 3-axis persona model may not capture all relevant interviewer behaviors (e.g., some interviewers have domain-specific quirks).

---

## ADR-017: Interview session state machine with error recovery

**Status:** Accepted | **Phase:** P0

**Context**
- A live voice interview is a stateful, time-bound process with distinct phases.
- Without explicit state management, voice agent codebases become unmanageable — race conditions between audio events, UI updates, and backend processing are the norm.
- Voice sessions can fail mid-interview (connection drops, mic issues, API errors) — recovery must be handled gracefully.

**Decision**

### State diagram

```
                    ┌──────────────────────────────────────────────┐
                    │            ERROR_RECOVERY                    │
                    │  (reconnect → resume | text_fallback | end)  │
                    └────────┬──────────────────┬──────────────────┘
                             ↕                  ↕
LOBBY → INTRO → QUESTION_ASKED → CANDIDATE_ANSWERING → FOLLOW_UP ──┐
                       ↑                                            │
                       │              TRANSITION ◄──────────────────┘
                       │                  │
                       └──────────────────┘
                                          │
                                    (last question)
                                          │
                                          ▼
                                      WRAP_UP → DEBRIEF → SESSION_ENDED
```

### State definitions

| State | Entry trigger | Active components | Exit trigger |
|-------|--------------|-------------------|-------------|
| `LOBBY` | User clicks "Start Interview" | Mic check, settings review, consent flow, mode selection | User confirms "Ready" |
| `INTRO` | Lobby confirmed | Interviewer introduces self (voiced), timer starts | Intro script complete |
| `QUESTION_ASKED` | Intro complete / transition complete | Interviewer asks question (voiced), question text displayed | Interviewer finishes speaking |
| `CANDIDATE_ANSWERING` | Interviewer finishes question | Turn-key active (PTT/VAD/manual), live transcript, thinking-time countdown | Turn-end signal received |
| `FOLLOW_UP` | Turn-end + follow-up decision = yes | Interviewer asks follow-up (voiced), same turn-key mechanics | Follow-up depth exhausted OR interviewer satisfied |
| `TRANSITION` | Follow-up complete OR no follow-up needed | Brief transition phrase ("Great, let's move on...") | Transition phrase complete |
| `WRAP_UP` | Last question's transition complete | "Do you have any questions for me?" phase, free conversation | User signals done OR time limit reached |
| `DEBRIEF` | Wrap-up complete | Evaluation runs (T3), interviewer voices summary, scores displayed, post-mortem begins | Debrief complete |
| `SESSION_ENDED` | Debrief complete | Session data finalized, recording saved, analytics computed | Terminal state |
| `ERROR_RECOVERY` | Connection drop / mic error / API error (from any active state) | Auto-reconnect (3 attempts, exponential backoff) → resume at last state | Reconnect success → resume; 3 failures → offer text fallback or end session |

### Error recovery scenarios

| Scenario | Detection | Recovery |
|----------|-----------|----------|
| WebRTC connection drops | `RTCPeerConnection.onconnectionstatechange → 'disconnected'/'failed'` | Attempt reconnect with new ephemeral token; resume from `CANDIDATE_ANSWERING` or `QUESTION_ASKED`; preserve transcript up to drop point |
| Mic permission revoked | `getUserMedia()` throws `NotAllowedError` | Pause state machine → show "Mic access lost" modal → re-request permission → resume OR switch to text input |
| OpenAI Realtime API 503/rate limit | Realtime session creation fails or session drops with error event | Graceful degradation to Practice Mode (local Whisper + Piper TTS) within same session; notify user |
| Candidate answer exceeds time limit | Timer in `CANDIDATE_ANSWERING` reaches per-question max | Interviewer gently interrupts: "I want to be respectful of time — let me ask a follow-up..." |
| Evaluation fails on transcribed answer | T3 model returns error or invalid schema | Flag question in debrief as "evaluation pending"; offer re-answer in text mode; do NOT silently skip |
| Network latency spike | RTT exceeds 2s sustained | Show "connection quality" indicator; if sustained >10s, offer to switch to text mode |

### State persistence

- Current state is persisted to Postgres on every transition
- On app crash/restart, session can resume from last persisted state (within 5-minute window)
- State transitions emit SSE events to the Electron client for UI synchronization

**Alternatives considered**
- No formal state machine (event-driven spaghetti): the #1 cause of bugs in voice agent products; rejected outright.
- Simpler 5-state machine (LOBBY → INTERVIEW → DEBRIEF → ENDED + ERROR): too coarse; can't distinguish question-asking from answering, which is critical for turn-taking and coaching signals.
- Client-side state management only: loses recovery on app crash; makes backend analytics harder.

**Consequences**
- Positive: deterministic behavior; race conditions are eliminated by state guards; error recovery is well-defined; state transitions are auditable (useful for debugging and for ADR-020 playback).
- Negative: state machine adds implementation complexity; edge cases at state boundaries need thorough testing; 10 states × 3 turn-taking modes = 30 combinations to verify.

---

## ADR-018: Real-time transcription with voice-first, text-fallback

**Status:** Accepted | **Phase:** P0 (transcript) → P2 (mid-session mode switch)

**Context**
- Transcription is the bridge between voice input and the existing text-based evaluation pipeline (ADR-005–007).
- Users need to see what was heard (real-time transcript) for confidence and debugging.
- Some users may prefer or need text input — the system must support both, but mode switching mid-session is complex.

**Decision**

### P0: Voice-first with real-time transcript display

**Transcript source:** OpenAI Realtime API emits `response.audio_transcript.delta` events for interviewer speech and `conversation.item.input_audio_transcription.completed` events for candidate speech. These are forwarded from the Electron client to the backend via SSE/POST.

**Display:** Live transcript in a side panel with:
- Speaker labels (🎤 Candidate / 🤖 Interviewer)
- Timestamps (elapsed session time)
- Confidence indicator (from Realtime API transcription confidence, when available)
- Auto-scroll with manual scroll-lock

**Technical vocabulary boosting:** Configure the Realtime API session with a `input_audio_transcription` model (`gpt-realtime-whisper`) and a custom prompt that includes technical terms:

```
Technical interview transcript. Common terms: Kubernetes, idempotency, 
CAP theorem, sharding, load balancer, microservices, event sourcing, 
CQRS, gRPC, WebSocket, Redis, PostgreSQL, DynamoDB, MapReduce, 
consistent hashing, circuit breaker, rate limiter, OAuth, JWT, 
REST API, GraphQL, Docker, CI/CD, terraform, DNS, CDN, L7 proxy...
```

**Transcript persistence:**
- `voice_transcripts` table: `session_id`, `turn_id`, `speaker` (candidate/interviewer), `text`, `start_ms`, `end_ms`, `confidence`, `is_corrected`
- Transcripts are written in near-real-time (buffered writes every 2 seconds to avoid per-word DB writes)

**Post-session transcript correction:**
- Users can edit transcript text after session ends
- Corrected transcripts are re-evaluated if the user requests it
- Corrections stored in `transcript_corrections` table for potential model fine-tuning

### P0: Text fallback

- Mode (voice or text) is selected at session start in LOBBY and **locked for the session** in P0
- Text mode uses the existing v1 pipeline unchanged (SSE streaming, POST submissions)
- Text mode is automatically offered when voice initialization fails (ERROR_RECOVERY)

### P2: Mid-session mode switch (deferred)

- User can switch between voice and text within a session
- When switching voice → text: transcript continues in text, interviewer responses appear as text
- When switching text → voice: interviewer speaks the next question; candidate speaks the answer
- This requires careful state machine integration and is deferred to P2

**Alternatives considered**
- Separate local Whisper for transcription: adds latency; redundant since Realtime API already produces transcripts.
- No transcript display: candidates can't verify what was heard; evaluation errors become invisible.
- Free mode switching from day 1: extremely complex UX (interviewer mid-sentence, user switches to text — what happens?); defer to P2 after the core voice experience is stable.

**Consequences**
- Positive: candidates see exactly what the system heard; transcript feeds directly into the existing evaluation pipeline; post-session corrections improve future accuracy.
- Negative: Realtime API transcription accuracy for technical terms is imperfect (~95%+ for common terms, lower for niche); transcript errors propagate to evaluation (mitigated by ADR-007's evidence validation failing gracefully on misquoted text).

---

## ADR-019: Live coaching signals & pressure simulation

**Status:** Accepted | **Phase:** P2

**Context**
- Candidates need feedback on *how* they communicate, not just *what* they say.
- Real interviews involve pressure — pushback, time constraints, uncomfortable silences — and candidates need to practice handling these.
- These features are polish, not core functionality. Shipping them before voice works reliably would be premature.

**Decision**

### Coaching signals (optional, toggled per session via preset)

All signals are computed from the real-time transcript (ADR-018) and displayed in a collapsible coaching panel.

| Signal | Computation | Display | Update frequency |
|--------|------------|---------|-----------------|
| **Filler word counter** | Regex match on transcript: `\b(um|uh|like|you know|basically|actually|so yeah)\b` | Running count + per-minute rate | Per transcript segment |
| **Speaking pace** | Word count / elapsed speaking time (exclude interviewer and silence segments) | WPM gauge with green (120–160), yellow (100–120, 160–200), red (<100, >200) zones | Every 5 seconds |
| **Structure detector** | T1 classifier on transcript chunk: "Is this answer following STAR/structured format?" Returns `{structured: bool, suggestion: string}` | Subtle flag: "Consider structuring with Situation → Task → Action → Result" | After 30 seconds of answering |
| **Time remaining** | Per-question timer from preset config | Countdown with color change at 25% remaining | Continuous |
| **Answer length** | Word count of candidate's current answer | Subtle indicator: "Short answer — consider elaborating" if <50 words and turn-end detected | On turn-end |

### Pressure simulation (optional, toggled per session)

Pressure features are **injected into the interviewer's behavior via system prompt modifiers** — they are NOT separate audio events.

| Pressure type | Implementation | Trigger |
|--------------|----------------|---------|
| **Pushback** | System prompt includes: "Occasionally challenge the candidate's assumptions. When they make a claim, ask 'Are you sure about that?' or 'What if the requirement changed to...?'" | Model-driven, ~1 per 3 questions |
| **Time pressure** | Visible countdown timer with audio tick at 1 minute remaining | Timer-based |
| **Uncomfortable silence** | System prompt includes: "After a weak answer, pause for 3–4 seconds before responding, as if you're considering. Do not fill the silence." | Model-driven, on weak answers |
| **Difficulty escalation** | After a high-scoring answer (evaluated post-turn), increase follow-up depth and complexity. After a low-scoring answer, maintain current difficulty (do NOT simplify in P2 — that's a future adaptation feature) | Post-turn evaluation score |

### What's NOT in P2 (deferred further)

- **Live difficulty adaptation** (adjusting difficulty *during* the answer based on streaming transcript analysis): too complex, requires real-time NLU, deferred to future exploration.
- **Facial expression analysis**: requires camera access, adds significant privacy concerns, deferred indefinitely.

**Alternatives considered**
- Always-on coaching: distracting; must be opt-in per session.
- Server-side coaching computation: adds latency; filler detection and pace calculation are simple enough for client-side computation on the transcript stream.
- LLM-based filler detection: overkill; regex on known filler patterns achieves >95% accuracy for English.

**Consequences**
- Positive: candidates get actionable feedback on communication style; pressure simulation prepares candidates for real interview stress; all features are opt-in, so candidates can choose their training intensity.
- Negative: filler detection may have higher false positives for non-native English speakers (different filler patterns); pace indicator may be inaccurate during long pauses (mitigation: exclude silence >3s from WPM calculation); pressure simulation adds complexity to system prompt management.

---

## ADR-020: Session recording, playback & post-mortem analytics

**Status:** Accepted | **Phase:** P2

**Context**
- Candidates learn most from reviewing their own performance — this is the feature that drives retention.
- Recording voice sessions raises privacy and storage concerns.
- A rich post-mortem (not just scores, but voice analytics and trend lines) differentiates this from generic scoring tools.

**Decision**

### Recording

**What's recorded per session:**
1. **Audio:** WebRTC audio stream captured via `MediaRecorder` API in Electron, saved as Opus-in-WebM locally
2. **Transcript:** Final transcript (with corrections) from `voice_transcripts` table
3. **State machine events:** Every state transition with timestamp, from `LOBBY` to `SESSION_ENDED`
4. **Coaching signals:** Filler counts, pace readings, structure flags per turn (if coaching was enabled)
5. **Evaluation results:** Per-question rubric scores from ADR-007

**Storage:**
- **Audio files:** Stored locally on the user's machine in `~/.ai-coach/recordings/`, **encrypted at rest** with a user-derived key (PBKDF2 from a user passphrase or machine keychain)
- **Metadata & analytics:** Stored in Postgres `session_recordings` table (session ID, file path, duration, date, preset used, overall score)
- **Retention:** Audio files kept for 90 days by default (configurable); metadata kept indefinitely for trend analytics
- **Cloud backup:** NOT implemented in P2 — local-only. Cloud sync is a future feature requiring consent and storage infrastructure.

**Consent:**
- Recording is **opt-in per session** — toggled in LOBBY
- Separate consent from mic access consent (mic ≠ recording)
- Clear indicator in UI when recording is active (red dot)

### Playback

**Playback UI (P2):**
- Audio player with play/pause/seek/speed controls (0.5x, 1x, 1.5x, 2x)
- Synchronized transcript highlighting: current spoken word is highlighted as audio plays
- Score overlay: per-question rubric scores displayed at the relevant timestamp
- Coaching annotations: filler words highlighted in transcript, pace graph overlaid on timeline
- Jump-to-question: click any question in the session outline to jump to that timestamp

**Implementation:**
- Audio playback via HTML5 `<audio>` element in Electron
- Transcript sync via timestamp matching (transcript segments have `start_ms`/`end_ms`)
- Built as a dedicated Electron route/view (`/session/:id/playback`)

### Post-mortem report

Auto-generated after every session and accessible from session history:

| Section | Content | Source |
|---------|---------|--------|
| **Score summary** | Per-question dimension scores (1–5), overall average | ADR-007 evaluation |
| **Evidence highlights** | Strongest and weakest evidence quotes from transcript | ADR-007 validation |
| **Voice analytics** | Avg WPM, filler count, filler rate (per-minute), silence ratio, answer length distribution | ADR-019 coaching signals |
| **Trend comparison** | Score trend across last 5/10/all sessions for same question type | Postgres aggregate query |
| **Improvement areas** | Top 3 dimensions with lowest scores across recent sessions | Aggregate analysis |
| **Hiring recommendation** | T3 model generates: "Based on this interview, here is my assessment as the interviewer..." — a paragraph-length verdict mimicking a real interviewer's debrief notes | T3 model call with full transcript + scores as context |

### Post-mortem schema

```json
{
  "type": "object",
  "properties": {
    "session_id": {"type": "string"},
    "date": {"type": "string", "format": "date-time"},
    "preset_used": {"type": "string"},
    "duration_minutes": {"type": "number"},
    "questions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "question_text": {"type": "string"},
          "answer_duration_seconds": {"type": "number"},
          "scores": {"$ref": "#/definitions/evaluation_dimensions"},
          "voice_analytics": {
            "type": "object",
            "properties": {
              "wpm": {"type": "number"},
              "filler_count": {"type": "integer"},
              "silence_ratio": {"type": "number"}
            }
          }
        }
      }
    },
    "overall_score": {"type": "number"},
    "trend": {
      "type": "object",
      "properties": {
        "previous_scores": {"type": "array", "items": {"type": "number"}},
        "improvement_pct": {"type": "number"}
      }
    },
    "hiring_recommendation": {"type": "string"},
    "top_improvement_areas": {"type": "array", "items": {"type": "string"}, "maxItems": 3}
  }
}
```

**Alternatives considered**
- No recording (scores only): candidates can't re-listen and self-assess; misses the most valuable learning loop.
- Cloud recording from day 1: storage cost and privacy risk; unnecessary for a single-user desktop app.
- Video recording (screen + camera): significantly more storage and privacy concerns; audio-only captures 90% of the value.
- Third-party analytics platform (Mixpanel, Amplitude): overkill for session-level analytics; Postgres aggregates are sufficient at this scale.

**Consequences**
- Positive: candidates can review and learn from recordings; trend lines show measurable improvement (motivating!); the "hiring recommendation" is a unique feature that competitors don't offer; local-only storage is a privacy advantage.
- Negative: playback UI with synchronized transcript is 2–3 weeks of frontend work; audio file management (encryption, retention, disk cleanup) adds operational code; the "hiring recommendation" prompt needs careful tuning to be useful without being demoralizing.

---

## Decision dependency map

### Original dependencies (v1)
- ADR-004 (routing tiers) depends on ADR-003 (gateway).
- ADR-005 (LLM classifier) depends on ADR-004 (T1 tier) and feeds ADR-009 (ledger → distillation data).
- ADR-007 (evidence validation) depends on ADR-006 (structured outputs).
- ADR-010 (harness) depends on ADR-009 (ledger) and gates changes to ADR-004 and all prompts.

### New dependencies (v2)

```
ADR-011 (voice) ─────► ADR-014 (turn-taking)
    │                      │
    │                      ▼
    ├────────────────► ADR-015 (human-like) ◄── ADR-016 (personas)
    │                                               │
    │                                               ▼
    ├────────────────► ADR-018 (transcript) ◄── ADR-017 (state machine)
    │                      │                        │
    │                      ▼                        │
    │                 ADR-019 (coaching) ◄───────────┘
    │                      │                        │
    │                      ▼                        │
    └────────────────► ADR-020 (recording) ◄────────┘
                           │
                           ▼
                      ADR-007 (evidence validation — voice transcripts)
                      ADR-009 (ledger — voice call tracking)
```

### Cross-cutting
- ADR-003 (gateway) is amended: Realtime API carve-out
- ADR-004 (routing) is amended: T4 voice tier
- ADR-009 (ledger) is amended: `transport` and `audio_duration_seconds` columns
- ADR-013 (streaming) is amended: dual-channel (SSE + WebRTC)

---

## Security & privacy considerations

| Concern | Decision |
|---------|----------|
| **Audio is biometric data** | Audio stored locally only, encrypted at rest (AES-256 with user-derived key) |
| **Mic consent** | Explicit permission request in LOBBY state; re-requested if revoked |
| **Recording consent** | Separate opt-in toggle per session; not implied by mic access |
| **Data retention** | Audio: 90 days default (configurable); transcripts: retained with session data; model call payloads: 90 days (ADR-009) |
| **Cloud transmission** | Audio goes to OpenAI Realtime API only (Exam Mode); no other cloud audio storage |
| **Transcript privacy** | Transcripts stored in Postgres; if using managed Postgres, ensure encryption at rest is enabled |
| **API key security** | Ephemeral client tokens for Realtime API (short-lived, scoped); backend holds the persistent API key |

---

## Open questions

1. **Question bank sourcing:** Hand-authored seed set vs. generated-then-reviewed? (Leaning: generate with T2, hand-review, ~100 questions to start.)
2. **Rubric authorship:** Fixed expert rubrics per question type vs. per-question generated rubrics? (Leaning: fixed per type + per-question weight overrides, to keep evaluations comparable across sessions.)
3. **Distillation trigger for ADR-005:** 500 labeled examples is a guess — revisit after first 100 classifications are audited for accuracy.
4. **Voice provider strategy:** OpenAI Realtime-only vs. hybrid with ElevenLabs for voice diversity? (Leaning: OpenAI-only for P0–P1; evaluate ElevenLabs in P2 if voice diversity is a user request.)
5. **Local TTS quality:** Is Piper TTS acceptable for Practice Mode, or does it need to be higher quality? (Test with 5 users before committing.)
6. **Recording storage limits:** What's the max local storage before cleanup? (Leaning: 5GB default, oldest recordings purged first, with user confirmation.)
7. **Coaching signal accuracy for non-native speakers:** Filler patterns differ significantly by L1 language. Support configurable filler word lists? (Deferred: ship with English defaults, add configuration in response to user feedback.)

---

## Architecture diagram (v2)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              ELECTRON CLIENT                                 │
│                                                                              │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │  Mic Capture │  │  Audio      │  │  Transcript  │  │  Coaching Panel  │  │
│  │  (getUserMe  │  │  Playback   │  │  View        │  │  (P2)            │  │
│  │  dia)        │  │             │  │              │  │                  │  │
│  └──────┬───────┘  └──────▲──────┘  └──────▲───────┘  └───────▲──────────┘  │
│         │                 │                │                  │              │
│  ┌──────▼─────────────────▼────────────────┼──────────────────┘              │
│  │          WebRTC Peer Connection         │                                │
│  │    (bidirectional audio + events)       │                                │
│  └──────┬──────────────────────────────────┤                                │
│         │                                  │         ┌──────────────────┐   │
│         │              SSE + HTTP ─────────┼────────►│  Session UI      │   │
│         │                                  │         │  State Machine   │   │
│         │                                  │         │  Settings/Lobby  │   │
│         │                                  │         │  Playback (P2)   │   │
│         │                                  │         └──────────────────┘   │
└─────────┼──────────────────────────────────┼───────────────────────────────┘
          │                                  │
          │ WebRTC                            │ HTTP/SSE
          │                                  │
          ▼                                  ▼
┌──────────────────────┐          ┌───────────────────────────────────┐
│  OpenAI Realtime API │          │         FastAPI Backend            │
│  (gpt-realtime-2)    │          │                                   │
│                      │          │  ┌─────────┐  ┌──────────────┐   │
│  - Speech-in/out     │          │  │ voice/  │  │ sessions/    │   │
│  - VAD               │          │  │         │  │              │   │
│  - Transcription     │          │  ├─────────┤  ├──────────────┤   │
│  - Turn management   │          │  │classify/│  │ evaluation/  │   │
│                      │          │  │         │  │              │   │
│                      │          │  ├─────────┤  ├──────────────┤   │
│                      │          │  │routing/ │  │ analytics/   │   │
│                      │          │  └─────────┘  └──────────────┘   │
│                      │          │         │                        │
└──────────────────────┘          └─────────┼────────────────────────┘
                                            │
                   ┌────────────────────────►│◄──────────────────────────┐
                   │                        │                           │
          ┌────────▼────────┐      ┌────────▼────────┐      ┌──────────▼────────┐
          │    Postgres     │      │  AI Gateway     │      │  Local Models     │
          │  (+ pgvector)   │      │  (Cloudflare/   │      │  (Whisper, Piper, │
          │                 │      │   LiteLLM)      │      │   Ollama/MLX)     │
          │  sessions       │      │  T1/T2/T3 only  │      │  Practice Mode    │
          │  transcripts    │      │                 │      │                   │
          │  evaluations    │      └─────────────────┘      └───────────────────┘
          │  personas       │
          │  presets        │
          │  model_calls    │
          │  recordings     │
          └─────────────────┘
```
