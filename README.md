# AI Interview Coach

Voice-based interview practice coach. Practice with a spoken interviewer (free, in-browser), or run a full AI-powered exam using the OpenAI Realtime API.

## What Works

### Verified end-to-end (tests + live runtime checks)
- **Lobby → Practice/Live → Debrief flow** — full lifecycle: create session → state machine transitions → transcript → cost → meta → ended session
- **Free Practice Mode (browser voice, no API key needed)**
  - `SpeechRecognition` (STT) + `speechSynthesis` (TTS) via the Web Speech API — Chrome/Edge/Safari
  - Local templated question bank per preset type (system design, behavioral, technical, project deep-dive)
  - Live interim transcript, skip button, wrap-up → debrief
- **Exam Mode (OpenAI Realtime API, GA flow)**
  - Backend mints ephemeral keys via `POST /v1/realtime/client_secrets`; browser connects via `POST /v1/realtime/calls`
  - PTT / Auto-detect (server VAD) / Manual turn-taking, switchable **live** via `session.update`
  - Reconnect on drop: re-mints a client secret from the stored `realtime_config`
  - Cost tracking (`voice_events` ledger), 502-with-detail on provider failures
- **Backend**
  - FastAPI + SQLAlchemy async + Postgres, Alembic migrations (001–003), idempotent persona/preset seeding at startup
  - State machine (lobby → intro → question → answering → follow-up → transition → wrap-up → debrief → ended) with atomic conditional updates
  - SSE event stream (ring buffer, resync on reconnect, terminal event published before cleanup)
  - API-key auth (`Bearer`) for all `/api/v2/*`, session-ID capability tokens for SSE
- **Frontend**: React 18 + Vite + TypeScript + **shadcn/ui** (Radix) + Tailwind, Electron wrapper, dark mode, error boundary, sonner toasts
- 50/50 backend tests, ruff clean, tsc/eslint clean, production build ~400 kB

## What Does NOT Work / Known Issues

1. **OPENAI_API_KEY required for Exam Mode** — the deployed backend never received one. Exam sessions return `502 OpenAI Realtime API unavailable`. Practice mode is unaffected.
2. **API key save live-update bug (frontend)** — after entering the backend `API_KEY` in the Lobby, the "saved" toast fires and the key is persisted to `localStorage`, but the Lobby does not always re-render into the setup screen. Fixed in source via an explicit `keySaved` state flag (see `Lobby.tsx` `handleSaveKey`) — **not yet verified in a browser** after the fix. Workaround if hit: reload the page (the key is already stored, so the Lobby opens into the setup screen).
3. **`LocalProtocolError` on Heroku → api.openai.com** — observed only with an invalid placeholder key; never tested with a real key. Verify when a real `OPENAI_API_KEY` is configured.
4. **Realtime event names** — transcript handling supports both GA (`response.output_audio_transcript.*`) and beta names as fallback; not verified against a live GA session (blocked by #1).
5. **Heroku version deleted** — see Deployment → Run locally for a full local stack instead.
6. Practice mode does not use personas' actual prompts (templated questions only) — a model-backed practice mode is future work.
7. Electron packaged app (`npm run electron:dev`) targets `localhost:8000` by default — set `VITE_BACKEND_URL` for remote backends.

## Architecture

```
frontend/  React + Vite + shadcn/ui + Electron wrapper
  src/renderer/
    components/   Lobby, LiveInterview (exam), PracticeInterview (browser voice),
                  Debrief, TranscriptPanel, TurnKeyBar, MicCheck, ...
    voice/        WebRTCManager (GA /calls), TurnManager (PTT/VAD/manual),
                  SSEManager, TranscriptManager, BrowserVoiceManager (Web Speech API),
                  questionBank (free-mode questions)
    lib/api.ts    typed API client (BACKEND_URL: VITE_BACKEND_URL → same-origin when https → localhost:8000)

backend/  FastAPI + SQLAlchemy async + Postgres + Alembic
  app/
    main.py               app factory, CORS, API-key middleware, static frontend hosting
    config.py             env-driven settings (DATABASE_URL, OPENAI_API_KEY, REALTIME_*)
    auth.py               Bearer middleware + SSE capability tokens
    state_machine.py      session state machine (atomic transitions, ended_at)
    sse_broker.py         in-memory ring buffer + subscribers
    voice/signaling.py    GA client_secrets minting, session config builder
    voice/error_recovery.py  reconnect (re-mint token from stored realtime_config)
    voice/cost.py         cost ledger + recording
    voice/personas.py     default persona seeding (GA voices: alloy/ash/shimmer/marin)
    voice/prompts.py      persona system-prompt rendering
    routers/              voice, transcript, presets, personas
    models.py             VoiceSession, VoiceTranscript, corrections, presets, ModelCall, ...
  alembic/                001 schema+seeds, 002 realtime_config column, 003 timestamp BigInteger
```

### Data flow
1. Lobby loads presets/personas (Bearer auth) → user picks preset + mode.
2. **Exam**: `POST /voice/session/create` mints an ephemeral key from the provider (`{REALTIME_BASE_URL}/client_secrets`) and returns `sdp_endpoint`. Browser does WebRTC SDP exchange against it, opens `oai-events` data channel. Client drives state transitions; SSE mirrors them.
3. **Practice**: same endpoint with `session_mode=practice` → no provider call. `BrowserVoiceManager` does STT/TTS locally.
4. Transcript segments, costs, corrections persist per session; Debrief reads them back.

## Provider Compatibility

Any OpenAI-compatible Realtime endpoint — configure via env (no code changes):

```
OPENAI_API_KEY=sk-...
REALTIME_BASE_URL=https://api.openai.com/v1/realtime   # or Azure/Groq/LiteLLM gateway
REALTIME_MODEL=gpt-realtime-2.1
REALTIME_WHISPER_MODEL=gpt-realtime-whisper
```

The backend returns `sdp_endpoint` per session; the browser POSTs its SDP offer there with the ephemeral key (no provider URL baked into the frontend).

## Run Locally

### 1. Postgres (Docker)
```bash
docker run -d --name ai-coach-db -e POSTGRES_DB=ai_coach -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
```

### 2. Backend
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env            # set OPENAI_API_KEY, API_KEY (random 32+ chars)
alembic upgrade head            # creates schema + seeds personas/presets
uvicorn app.main:app --reload --port 8000
```
Health check: `curl localhost:8000/health` → `{"status":"ok","version":"gpt-realtime-2.1"}`

### 3. Frontend
```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173
# or Electron: npm run electron:dev
```
Open the app, paste your backend `API_KEY` (from `backend/.env`), pick a preset:
- **Practice** — works immediately (browser voice, free)
- **Exam** — needs `OPENAI_API_KEY` set in `backend/.env`

### Verify
```bash
cd backend && pytest && ruff check .
cd frontend && npm run typecheck && npm run lint && npm run build
```

## API Surface (all `/api/v2/*`, Bearer auth)

| Endpoint | Purpose |
|---|---|
| `GET /presets`, `/personas` | Seed data for the Lobby |
| `POST /voice/session/create` | Create session (exam → mints ephemeral key; practice → no provider call) |
| `POST /voice/state/transition` | State machine event (session_start, intro_complete, candidate_speech_started, turn_end, next_question, last_question_done, wrap_up_complete, debrief_complete, end_session) |
| `POST /voice/state/error` | Error recovery (connection_drop re-mints token; mic_error; api_error) |
| `GET /voice/session/{id}/state`, `/meta`, `/cost` | Snapshots |
| `POST /voice/session/{id}/cost/record` | Cost ledger row |
| `GET /voice/sse/events?session_id=` | SSE stream (capability token = session UUID) |
| `POST /voice/transcript/segment`, `GET /voice/transcript/{id}`, `POST /voice/transcript/correct` | Transcript |
| `GET /health` | Health + model version |

## Deploy

One-command Docker build (multi-stage: frontend build → python runtime, serves the SPA too):

```bash
docker build -t ai-coach . && docker run -p 8000:8000 -e DATABASE_URL=... -e OPENAI_API_KEY=... -e API_KEY=... ai-coach
```

The container runs `alembic upgrade head && uvicorn app.main:app` at boot. The app is also a working web app at `/` (not just Electron).

**Heroku note:** was deployed to `ai-coach-backend` (container stack + Postgres essential-0) and **deleted on request** — redeploy any time with `git push heroku main` from `main`.

## What's Next (suggested order)

1. Set a real `OPENAI_API_KEY` and run one live exam session; verify GA event names & cost flow end-to-end
2. Confirm the Lobby API-key save fix in a browser (known issue #2)
3. Model-backed practice mode (reuse personas' prompts without audio spend — text-only)
4. Multi-user sessions, session history listing, preset CRUD UI (backend endpoints already exist)
5. Serve real-time cost ticks to the UI during exam sessions (SSE cost events)
