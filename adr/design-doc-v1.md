# Architecture Decision Records — Interview Practice Coach

**Project:** AI Interview Practice Coach (mock interviews with intent classification, rubric scoring, evidence-linked feedback)
**Author:** Solo build
**Date:** 2026-08-07
**Status legend:** Proposed | Accepted | Deferred | Superseded

## Index

| # | Decision | Status |
|---|----------|--------|
| ADR-001 | Modular monolith backend | Accepted |
| ADR-002 | Reuse Electron shell for v1 frontend | Accepted |
| ADR-003 | OpenAI-compatible model gateway | Accepted |
| ADR-004 | Task-based model routing tiers | Accepted |
| ADR-005 | LLM few-shot intent classifier replacing regex tier | Accepted |
| ADR-006 | Schema-enforced structured outputs | Accepted |
| ADR-007 | Evidence-linked feedback with deterministic quote validation | Accepted |
| ADR-008 | Postgres + pgvector as single datastore | Accepted |
| ADR-009 | Per-call model observability ledger | Accepted |
| ADR-010 | Golden-set evaluation harness with prompt versioning | Accepted |
| ADR-011 | Local Whisper for voice input | Deferred (v2) |
| ADR-012 | Single-container deployment | Accepted |
| ADR-013 | SSE for token streaming | Accepted |

---

## ADR-001: Modular monolith backend

**Status:** Accepted

**Context**
- Solo developer building a portfolio project on a 4-week timeline.
- The system has distinct concerns (sessions, classification, evaluation, routing, analytics) but no independent scaling or team-ownership requirements.
- Streaming responses and async evaluation jobs are required.

**Decision**
Build a single FastAPI application as a modular monolith with enforced internal module boundaries: `sessions/`, `classification/`, `evaluation/`, `routing/`, `analytics/`. Modules communicate through Python interfaces, not shared database tables.

**Alternatives considered**
- Microservices: operational overhead (service discovery, distributed tracing, multiple deploys) unjustified for one developer and one user-facing flow.
- Serverless functions: cold starts hurt the interactive interview loop; streaming support is awkward; local dev parity is poor.

**Consequences**
- Positive: one deployable, one local dev command, trivial refactoring across module lines, easy to demo.
- Negative: module discipline is by convention only; boundaries must be defended in code review (import-linter or equivalent).
- Forward-compatible: any module (most likely `evaluation/`) can be extracted into a worker later because boundaries are explicit.

---

## ADR-002: Reuse Electron shell for v1 frontend

**Status:** Accepted

**Context**
- An Electron application already exists with interview-session UI and the three-tier intent classifier.
- Rebuilding a web frontend would consume a significant fraction of the 4-week timeline without differentiating the portfolio.

**Decision**
Keep the existing Electron app as the v1 client. It calls the FastAPI backend over HTTP/SSE. A web frontend is deferred.

**Alternatives considered**
- Next.js web-first: better for sharing a demo link, but duplicates existing UI work.
- Terminal client: fastest, but weak as a portfolio artifact.

**Consequences**
- Positive: MVP timeline protected; existing session UI and classifier integration carry over.
- Negative: demo requires installing a desktop app; a read-only web session-viewer may be added in week 4 to mitigate.

---

## ADR-003: OpenAI-compatible model gateway

**Status:** Accepted

**Context**
- The product uses multiple model providers with different strengths and prices.
- Provider SDKs differ; hard-coding one provider couples the product to its pricing and availability.
- Prior research exists on AI gateways (e.g., Cloudflare AI Gateway) exposing a single OpenAI-compatible endpoint over multiple provider keys.

**Decision**
All model traffic goes through an OpenAI-compatible gateway (Cloudflare AI Gateway or self-hosted LiteLLM proxy). The application holds one gateway key; the gateway holds provider keys. Per-task routing is expressed as gateway model aliases (e.g., `ipc-classify`, `ipc-generate`, `ipc-evaluate`).

**Alternatives considered**
- Direct per-provider SDKs in app code: fastest to start, but routing, fallback, and key rotation become application concerns.
- Fully custom in-app router: maximum control, but rebuilds solved problems (retries, rate limits, caching).

**Consequences**
- Positive: provider swaps are config changes; caching and rate limiting at the edge; clean cost attribution per alias.
- Negative: one more infrastructure component; gateway-specific features (e.g., provider-native structured output modes) may be normalized away — see ADR-006.

---

## ADR-004: Task-based model routing tiers

**Status:** Accepted

**Context**
- Token budget is finite; tasks differ sharply in required capability.
- Classification is a narrow, high-frequency task; evaluation is a low-frequency, high-stakes reasoning task.

**Decision**
Three routing tiers, defined in versioned config:

| Tier | Tasks | Model class | Est. tokens/call |
|------|-------|-------------|------------------|
| T1 | Intent classification, transcript cleanup | Cheapest API model or local model (Ollama/MLX on M2 Max) | ~300 |
| T2 | Follow-up question generation, session summary | Mid-tier (DeepSeek Flash / GLM class) | ~600–1k |
| T3 | Answer evaluation, system-design critique | Premium reasoning (Sonnet / GPT / DeepSeek Pro class) | ~3–4k |

Target: ≤20k tokens per 10-question mock session (~70% reduction vs. all-premium routing).

**Alternatives considered**
- Single premium model for everything: simplest, ~3–4x the cost, no routing story to show.
- Single cheap model: unacceptable evaluation quality, which is the product's core value.

**Consequences**
- Positive: cost profile scales with usage; the routing table itself is a portfolio artifact.
- Negative: quality regressions can hide in tier changes; mitigated by the harness in ADR-010.

---

## ADR-005: LLM few-shot intent classifier replacing the regex tier

**Status:** Accepted

**Context**
- The existing three-tier classifier (regex → zero-shot MobileBERT → message statistics) underperforms: the regex tier fails to reliably distinguish system-design questions (e.g., "design a rate limiter"), behavioral questions, and project deep-dive questions.
- Misclassification routes answers to the wrong rubric, corrupting downstream evaluation.

**Decision**
Replace the regex tier with a few-shot prompted T1 model returning `{label, confidence}`. Log every classification with the raw question text. When ~500 labeled examples accumulate, distill to a small local model (fine-tuned classifier or local LLM) and demote the API call to a fallback for low-confidence cases.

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

**Alternatives considered**
- Trust the model: unacceptable trust risk for the product's core differentiator.
- Second LLM as quote validator: spends tokens to check what a substring match checks for free; LLM validators also hallucinate.

**Consequences**
- Positive: feedback is auditable and demo-able; deterministic validation is a distinctive engineering talking point (LLM output verified without LLM calls).
- Negative: ~1–2% of evaluations consume a retry; quote normalization (whitespace, punctuation) needs care to avoid false rejections.

---

## ADR-008: Postgres + pgvector as single datastore

**Status:** Accepted

**Context**
- Data is predominantly relational: sessions, turns, questions, rubrics, evaluations, model calls.
- The question bank needs semantic retrieval ("find similar system-design questions").

**Decision**
Postgres 16 with pgvector. One database for relational data and embeddings. No separate vector store.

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
| `task_type` | classify / generate / evaluate / summarize |
| `model_alias`, `provider_model` | Routing analysis |
| `prompt_version` | Harness regression tracking (ADR-010) |
| `tokens_in`, `tokens_out`, `latency_ms`, `cost_usd` | Cost dashboard |
| `request_hash`, `response_json` | Distillation dataset, debugging |

**Alternatives considered**
- Gateway analytics only: loses application-level correlation (session, turn, prompt version).
- Sampled logging: cheaper, but the full ledger is the distillation dataset — sampling destroys it.

**Consequences**
- Positive: the cost dashboard, eval harness, and classifier distillation all read from one table; "every model call is ledgered" is a strong system-design interview answer.
- Negative: one synchronous insert per call (negligible); response payloads grow storage (~GBs over heavy use — retention policy: keep responses 90 days, keep aggregates forever).

---

## ADR-010: Golden-set evaluation harness with prompt versioning

**Status:** Accepted

**Context**
- Prompt and model-tier changes are the primary development activity, and each can silently regress feedback quality.
- "It looked good when I tried it" is not a regression strategy.

**Decision**
Maintain a golden set of 30–50 question/answer pairs with hand-written scores and expected evidence spans. Every prompt version and every routing-tier change runs the harness in CI-ish fashion (a `make eval` target). Tracked metrics: score agreement with human labels (mean absolute error and Cohen's kappa), evidence-quote validity rate, p50/p95 latency, cost per evaluation. Prompts are stored as versioned files in `prompts/`; `prompt_version` is stamped on every ledger row (ADR-009).

**Alternatives considered**
- Manual spot-checking: no regression detection, no numbers for the portfolio.
- Hosted eval platform (Braintrust, LangSmith, etc.): good tools, but building the harness is itself the portfolio differentiator and keeps data local.

**Consequences**
- Positive: prompt engineering becomes measurable; the eval report (agreement, cost, latency per version) is a publishable artifact.
- Negative: 30–50 hand-labeled examples is real upfront effort (~1 weekend); golden set must grow as new question types are added.

---

## ADR-011: Local Whisper for voice input

**Status:** Deferred (v2)

**Context**
- Spoken answers are the realistic interview modality, but voice adds capture, transcription, and streaming-partial-transcript complexity.
- MVP scope is text-only to protect the 4-week timeline.

**Decision**
Defer voice to v2. When implemented, use a locally running Whisper model (whisper.cpp / faster-whisper on the M2 Max) rather than a transcription API. Text path remains available permanently.

**Alternatives considered**
- Whisper API: per-minute cost forever; unnecessary given capable local hardware.
- Browser/Electron Web Speech API: free but accuracy and punctuation are poor for technical vocabulary ("idempotency", "Kubernetes").

**Consequences**
- Positive: MVP ships on time; v2 voice has zero marginal transcription cost.
- Negative: practice fidelity is lower in v1; partial-transcript streaming is an unsolved design problem until v2.

---

## ADR-012: Single-container deployment

**Status:** Accepted

**Context**
- Portfolio demo traffic is near zero; availability requirements are "the link works during an interview."
- Deployment targets previously researched: GCP, DigitalOcean, Heroku-class platforms.

**Decision**
One Docker image (FastAPI + worker in-process) deployed to a managed container platform (DigitalOcean App Platform or GCP Cloud Run), with managed Postgres. The gateway and local models remain external dependencies.

**Alternatives considered**
- Kubernetes: resume buzzword, operationally absurd for one container.
- Multi-tier serverless: conflicts with ADR-001 and SSE streaming (ADR-013).

**Consequences**
- Positive: deploys in minutes; ~$10–25/month; the Dockerfile and compose setup are reviewable artifacts.
- Negative: no HA; cold-start risk on scale-to-zero platforms — pin minimum instances to 1 during interview season.

---

## ADR-013: SSE for token streaming

**Status:** Accepted

**Context**
- Evaluation feedback and generated questions should stream token-by-token for perceived responsiveness.
- The data flow is overwhelmingly server→client; the client sends discrete submissions, not a stream.

**Decision**
Server-Sent Events for all model-output streaming. Plain POST endpoints for submissions and commands.

**Alternatives considered**
- WebSockets: bidirectional capability the product doesn't need until v2 voice (ADR-011); more connection-management code.
- No streaming (poll for completion): evaluation takes 5–15s on T3 models; unstreamed waits feel broken.

**Consequences**
- Positive: trivially implemented with FastAPI `StreamingResponse`; works through the gateway and standard proxies; auto-reconnect via `EventSource`.
- Negative: v2 voice may introduce WebSockets alongside SSE — acceptable, the two channels serve different purposes.

---

## Decision dependency map

- ADR-004 (routing tiers) depends on ADR-003 (gateway).
- ADR-005 (LLM classifier) depends on ADR-004 (T1 tier) and feeds ADR-009 (ledger → distillation data).
- ADR-007 (evidence validation) depends on ADR-006 (structured outputs).
- ADR-010 (harness) depends on ADR-009 (ledger) and gates changes to ADR-004 and all prompts.
- ADR-011 (voice) is deferred behind everything; ADR-013 anticipates it.

## Open questions

1. Question bank sourcing: hand-authored seed set vs. generated-then-reviewed? (Leaning: generate with T2, hand-review, ~100 questions to start.)
2. Rubric authorship: fixed expert rubrics per question type vs. per-question generated rubrics? (Leaning: fixed per type + per-question weight overrides, to keep evaluations comparable across sessions.)
3. Distillation trigger for ADR-005: 500 labeled examples is a guess — revisit after first 100 classifications are audited for accuracy.
