# AI Interview Coach — Full Implementation Plan v2

**Project:** AI Interview Practice Coach  
**Date:** 2026-08-08  
**Design Doc:** [`design-doc.md`](file:///Users/venkatasai/CascadeProjects/Ai%20Coach/adr/design-doc.md) (v2, 20 ADRs)  
**UI Framework:** React + shadcn/ui + Tailwind CSS (inside Electron)  
**Backend:** FastAPI (Python)  
**Database:** Postgres 16 + pgvector

---

## Table of Contents

1. [Product Vision](#product-vision)
2. [User Personas](#user-personas)
3. [Non-Functional Requirements](#non-functional-requirements)
4. [Compatibility Strategy](#compatibility-strategy)
5. [Human-Like Accuracy Targets](#human-like-accuracy-targets)
6. [UI Component Map (shadcn/ui)](#ui-component-map)
7. [Epic 1: Voice Infrastructure (P0)](#epic-1-voice-infrastructure-p0)
8. [Epic 2: Interview State Machine (P0)](#epic-2-interview-state-machine-p0)
9. [Epic 3: Turn-Taking Controls (P0→P1)](#epic-3-turn-taking-controls-p0p1)
10. [Epic 4: Real-Time Transcription (P0)](#epic-4-real-time-transcription-p0)
11. [Epic 5: Human-Like Response Engine (P1)](#epic-5-human-like-response-engine-p1)
12. [Epic 6: Interviewer Personas & Presets (P1)](#epic-6-interviewer-personas--presets-p1)
13. [Epic 7: Live Coaching Signals (P2)](#epic-7-live-coaching-signals-p2)
14. [Epic 8: Session Recording & Post-Mortem (P2)](#epic-8-session-recording--post-mortem-p2)
15. [Epic 9: Compatibility & Migration (Cross-cutting)](#epic-9-compatibility--migration-cross-cutting)
16. [Release Checklist](#release-checklist)

---

## Product Vision

> **A solo developer's interview coach that simulates sitting across from a real interviewer** — with live voice conversations, natural turn-taking, configurable personas, and evidence-backed feedback that shows you *exactly* what to improve.

### Success criteria
- A user can complete a full 30-minute voice interview session with zero crashes
- The interviewer responds in <800ms (Exam Mode) with natural-sounding speech
- Post-session feedback cites specific quotes from what the user actually said
- Users report "it felt like talking to a person" in qualitative testing (target: 4/5 on naturalness scale)

---

## User Personas

### Primary: The Job-Seeking Engineer
**Name:** Priya  
**Background:** 3 YOE, preparing for senior SWE interviews at big tech  
**Goals:** Practice system design and behavioral questions out loud, get specific feedback, track improvement  
**Pain points:** No practice partner available at 11pm; generic "you did great!" feedback from existing tools; can't hear how she sounds  
**Key user stories:** US-001 through US-008

### Secondary: The Career Switcher  
**Name:** Marcus  
**Background:** Bootcamp grad, first tech interviews, nervous about speaking  
**Goals:** Build confidence speaking technical concepts aloud, practice with a non-judgmental partner  
**Pain points:** Intimidated by voice; needs supportive persona; wants to start with text and graduate to voice  
**Key user stories:** US-009 through US-012

---

## Non-Functional Requirements

| ID | Category | Requirement | Target | Measurement |
|----|----------|-------------|--------|-------------|
| NFR-01 | Latency | Voice-to-voice response time (Exam Mode) | <800ms to first audio byte | p50 measured over 100 turns |
| NFR-02 | Latency | Voice-to-voice response time (Practice Mode) | <2500ms to first audio byte | p50 measured over 100 turns |
| NFR-03 | Latency | State machine transition | <50ms | Backend instrumentation |
| NFR-04 | Availability | Session completion rate (no crashes/drops) | >95% of started sessions complete | Session completion log |
| NFR-05 | Cost | Exam Mode per-minute blended cost | <$0.35/min | Model calls ledger (ADR-009) |
| NFR-06 | Cost | Practice Mode per-minute blended cost | <$0.02/min (local models) | Model calls ledger |
| NFR-07 | Accuracy | Transcription word error rate (WER) for technical vocabulary | <8% | Golden set of 50 technical utterances |
| NFR-08 | Accuracy | Evidence quote validation pass rate | >90% on first attempt | Evaluation harness (ADR-010) |
| NFR-09 | Accuracy | Filler word detection precision | >95% | Test set of 200 transcript segments |
| NFR-10 | Security | Audio encryption at rest | AES-256 | Automated test |
| NFR-11 | Storage | Max local recording storage | 5GB default, configurable | Settings UI |
| NFR-12 | Compatibility | Schema migration backward compat | All v1 sessions readable in v2 | Migration test suite |
| NFR-13 | Compatibility | API backward compat | v1 text endpoints unchanged | Integration tests |
| NFR-14 | UX | Time-to-first-interview from fresh install | <3 minutes | Manual test |

---

## Compatibility Strategy

### Forward Compatibility (v2 → future versions)

| Layer | Strategy | Implementation |
|-------|----------|----------------|
| **Database schemas** | Alembic migrations with `down_revision` chains. All new columns are nullable or have defaults. Never remove columns — deprecate with `_deprecated` suffix | Every schema change ships as a numbered Alembic migration |
| **API endpoints** | Versioned URL prefix: `/api/v1/` (text), `/api/v2/` (voice). v1 endpoints are never removed. New fields in response bodies are additive-only (never rename/remove) | OpenAPI spec generated from FastAPI; breaking change detection via `openapi-diff` in CI |
| **Preset/persona JSON** | `"version"` field in every preset. Loader handles version negotiation: unknown future fields are silently ignored (open-world assumption) | JSON Schema + version-aware deserializer |
| **Prompt versions** | Prompts stored as versioned files (`prompts/evaluate_v3.md`). Prompt version stamped in ledger. New prompt versions don't delete old files | `prompt_version` column in `model_calls` table |
| **Session recordings** | Recording format includes `format_version` header. Future players must handle unknown event types by skipping them | Event log schema with `"type"` field; unknown types logged as warnings |
| **Electron IPC** | IPC message schema includes `"version"` field. Renderer and main process negotiate version on startup | Semantic versioning on IPC protocol |

### Backward Compatibility (v2 reading v1 data)

| Layer | Guarantee | Implementation |
|-------|-----------|----------------|
| **v1 sessions** | All text-only sessions from v1 are fully readable, evaluable, and displayable in v2 | v2 treats `voice_session_id = null` as text-mode; all queries filter correctly |
| **v1 evaluations** | Existing evaluation scores and evidence quotes are preserved unchanged | No schema changes to `evaluations` table; v2 adds new tables, doesn't modify existing |
| **v1 model_calls** | Existing ledger rows remain valid; new columns (`transport`, `audio_duration_seconds`) default to `'gateway'` and `null` | Alembic migration with `server_default` |
| **v1 question bank** | Question bank entries work identically in voice and text sessions | Questions are mode-agnostic by design |
| **v1 golden set** | Existing harness test cases continue to pass without modification | Harness runs v1 cases with text pipeline; v2 cases added separately |

### Migration path

```
v1 DB ──[Alembic migrate]──► v2 DB
         │
         ├─ ADD TABLE voice_sessions
         ├─ ADD TABLE voice_transcripts  
         ├─ ADD TABLE transcript_corrections
         ├─ ADD TABLE interviewer_personas
         ├─ ADD TABLE session_presets
         ├─ ADD TABLE coaching_events (P2)
         ├─ ADD TABLE session_recordings (P2)
         ├─ ALTER TABLE model_calls ADD COLUMN transport DEFAULT 'gateway'
         ├─ ALTER TABLE model_calls ADD COLUMN audio_duration_seconds NULL
         └─ INSERT default presets INTO session_presets
```

---

## Human-Like Accuracy Targets

"Human-like" is measurable. Here are the specific targets and how we validate them:

### Voice naturalness

| Dimension | Target | How measured | Baseline (current) |
|-----------|--------|-------------|-------------------|
| **Response latency** | <800ms first byte (matches human ~600ms conversational gap) | WebRTC timestamp diff | N/A (text only) |
| **Prosody variation** | Interviewer pitch/rate varies by >15% between phases (intro vs. probing) | Spectral analysis on 10 recorded sessions | N/A |
| **Filler naturalness** | Zero robotic/repetitive filler patterns over a 30-min session | Manual review of 5 sessions | N/A |
| **Turn-taking accuracy** | <3% false turn-ends per session (VAD mode) | Count of user complaints "it cut me off" in test sessions | N/A |
| **Pause realism** | Interviewer pause length 500–2000ms, never <200ms or >4000ms (except deliberate pressure silence) | Timestamp analysis on audio | N/A |

### Evaluation accuracy (building on v1)

| Dimension | Target | How measured | v1 baseline |
|-----------|--------|-------------|-------------|
| **Score agreement** | Cohen's κ > 0.7 with human labels (substantial agreement) | Golden set harness (ADR-010) | TBD (first golden set) |
| **Score MAE** | <0.8 on 1–5 scale vs. human labels | Golden set harness | TBD |
| **Evidence validity** | >90% quotes are verbatim substrings of transcript | Deterministic validator (ADR-007) | TBD |
| **Evidence validity (voice)** | >85% (lower due to transcription artifacts) | Same validator on voice transcripts | N/A |
| **Feedback specificity** | Zero generic phrases ("good job", "consider improving") in output | Regex scan on 50 evaluations for banned phrases | TBD |

### Interviewer behavioral realism

| Dimension | Target | How measured |
|-----------|--------|-------------|
| **Follow-up relevance** | >90% of follow-ups directly reference candidate's previous answer | Manual review of 20 sessions; each follow-up tagged relevant/irrelevant |
| **Persona consistency** | Interviewer stays in character for full session (0 persona breaks) | Manual review; persona break = using wrong formality/tone for selected persona |
| **Question pacing** | Question difficulty follows preset curve (fixed/escalating/random) within ±1 level | Log difficulty level per question; compare to preset curve |
| **Probing depth** | When candidate gives surface answer, interviewer probes deeper >80% of the time | Manual review of 20 weak-answer segments |
| **Wrap-up realism** | "Any questions for me?" phase handles ≥5 common candidate questions naturally | Script 5 test questions; verify natural responses |

---

## UI Component Map (shadcn/ui)

### Required shadcn/ui components

```bash
# Core layout
npx shadcn@latest add card button badge separator tabs scroll-area

# Forms & inputs
npx shadcn@latest add input textarea select slider switch toggle toggle-group label

# Overlays & feedback
npx shadcn@latest add dialog sheet alert-dialog tooltip popover toast sonner

# Data display
npx shadcn@latest add table avatar progress skeleton

# Navigation
npx shadcn@latest add command dropdown-menu menubar navigation-menu

# Rich interactions  
npx shadcn@latest add accordion collapsible hover-card resizable
```

### Custom components (built on shadcn primitives)

| Component | Built with | Used in |
|-----------|-----------|---------|
| `<VoiceOrb />` | Canvas + Web Audio API + `<Button>` | Live interview — pulsing orb showing who's speaking |
| `<WaveformVisualizer />` | Canvas + Web Audio API + `<Card>` | Mic check, recording playback |
| `<TranscriptPanel />` | `<ScrollArea>` + `<Card>` + `<Badge>` | Live transcript display |
| `<TurnKeyBar />` | `<Button>` + `<Toggle>` + `<Tooltip>` | PTT / VAD / Manual turn controls |
| `<InterviewTimer />` | `<Badge>` + `<Progress>` | Session and per-question countdown |
| `<MicCheck />` | `<Dialog>` + `<WaveformVisualizer>` + `<Button>` | LOBBY state — verify mic works |
| `<PersonaPicker />` | `<Command>` + `<Card>` + `<Avatar>` + `<Badge>` | Preset/persona selection |
| `<PresetBuilder />` | `<Sheet>` + `<Select>` + `<Slider>` + `<Switch>` + `<ToggleGroup>` | Custom session configuration |
| `<CoachingPanel />` | `<Collapsible>` + `<Card>` + `<Badge>` + `<Progress>` | Real-time coaching signals |
| `<ScoreCard />` | `<Card>` + `<Table>` + `<Badge>` + `<Progress>` | Debrief — per-dimension scores |
| `<EvidenceQuote />` | `<Card>` + `<Badge>` | Debrief — cited quote with validation status |
| `<SessionPlayback />` | `<Card>` + `<Slider>` + `<Button>` + `<TranscriptPanel>` | Recording playback with sync |
| `<TrendChart />` | Recharts + `<Card>` | Post-mortem — score trends |
| `<CostIndicator />` | `<Badge>` + `<Tooltip>` | Live cost display during Exam Mode |
| `<ConnectionStatus />` | `<Badge>` + `<Tooltip>` | WebRTC connection quality indicator |
| `<ConsentDialog />` | `<AlertDialog>` + `<Switch>` | LOBBY — mic + recording consent |
| `<StateBreadcrumb />` | `<Badge>` chain | Shows current interview state |

### Screen-to-component mapping

#### Screen: Lobby (`/session/new`)
```
┌─────────────────────────────────────────────────────────┐
│  <NavigationMenu>                                       │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  <Card>                                                 │
│    <PersonaPicker />           ← Command palette        │
│    <PresetBuilder />           ← Sheet (slide-in)       │
│  </Card>                                                │
│                                                         │
│  <Card>                                                 │
│    <MicCheck />                ← Dialog with waveform   │
│    <ConsentDialog />           ← AlertDialog            │
│  </Card>                                                │
│                                                         │
│  <Card>                                                 │
│    Session Mode: <ToggleGroup> [Practice] [Exam]        │
│    Turn-taking:  <ToggleGroup> [PTT] [VAD] [Manual]     │
│    Duration:     <Slider> 15–90 min                     │
│    Coaching:     <Switch> On/Off                         │
│    Cost est:     <CostIndicator />                      │
│  </Card>                                                │
│                                                         │
│  <Button size="lg"> Start Interview </Button>           │
└─────────────────────────────────────────────────────────┘
```

#### Screen: Live Interview (`/session/:id/live`)
```
┌──────────────────────────┬──────────────────────────────┐
│                          │                              │
│  <Card> Interview Area   │  <TranscriptPanel />         │
│                          │    <ScrollArea>              │
│    <VoiceOrb />          │      <Badge>Interviewer</Badge>│
│    <StateBreadcrumb />   │      "Tell me about a time..." │
│    <InterviewTimer />    │                              │
│                          │      <Badge>You</Badge>      │
│    <TurnKeyBar />        │      "So at my previous..."  │
│      [🎤 Hold to Talk]   │                              │
│      [⏭ Next Question]  │    </ScrollArea>             │
│      [⏹ End Session]    │                              │
│                          ├──────────────────────────────┤
│    <ConnectionStatus />  │  <CoachingPanel /> (if on)   │
│    <CostIndicator />     │    Fillers: 3 (0.8/min)      │
│                          │    Pace: 142 WPM ✓           │
│                          │    Structure: STAR ✓          │
│                          │    Time left: 4:32            │
│                          │                              │
└──────────────────────────┴──────────────────────────────┘
```

#### Screen: Debrief (`/session/:id/debrief`)
```
┌─────────────────────────────────────────────────────────┐
│  <Tabs>  [Scores]  [Transcript]  [Voice Analytics]      │
├─────────────────────────────────────────────────────────┤
│  Tab: Scores                                            │
│                                                         │
│  <ScoreCard dimension="Problem Decomposition" score=4>  │
│    <EvidenceQuote status="verified">                    │
│      "I'd start by breaking this into read-heavy and    │
│       write-heavy paths..."                             │
│    </EvidenceQuote>                                     │
│    Gap: Could have discussed specific caching strategies │
│    Suggestion: Mention Redis or CDN layer               │
│  </ScoreCard>                                           │
│                                                         │
│  <ScoreCard dimension="Scalability" score=3>            │
│    <EvidenceQuote status="verified">                    │
│      "We could shard by user ID..."                     │
│    </EvidenceQuote>                                     │
│    Gap: No discussion of hot partition handling          │
│  </ScoreCard>                                           │
│                                                         │
│  ...                                                    │
│                                                         │
│  <Card> Overall: 3.6/5.0 </Card>                        │
│  <Card> Hiring Recommendation (AI): "Lean hire with     │
│         reservations on scalability depth..." </Card>    │
│                                                         │
│  <TrendChart sessions={lastFive} />                     │
└─────────────────────────────────────────────────────────┘
```

#### Screen: Session History (`/sessions`)
```
┌─────────────────────────────────────────────────────────┐
│  <Table>                                                │
│    Date       | Preset           | Score | Duration     │
│    Aug 7      | Big Tech SD      | 3.6   | 42 min  [▶] │
│    Aug 5      | Behavioral       | 4.1   | 28 min  [▶] │
│    Aug 3      | Startup Deep-Dive| 3.2   | 55 min  [▶] │
│  </Table>                                               │
│                                                         │
│  <TrendChart sessions={all} />                          │
└─────────────────────────────────────────────────────────┘
```

#### Screen: Playback (`/session/:id/playback`) — P2
```
┌─────────────────────────────────────────────────────────┐
│  <SessionPlayback>                                      │
│    ▶ ██████████░░░░░░░░░░░░░ 18:42 / 42:00   1x ▼     │
│                                                         │
│    <TranscriptPanel synced=true>                        │
│      [Q1 02:15] Interviewer: "Design a URL shortener..."│
│      [A1 02:18] >>>You: "Sure, let me start with the   │
│                     requirements..."<<<  ← highlighted  │
│      [Score: 4/5] [Fillers: 2] [WPM: 138]              │
│    </TranscriptPanel>                                   │
│                                                         │
│  </SessionPlayback>                                     │
└─────────────────────────────────────────────────────────┘
```

---

## Epic 1: Voice Infrastructure (P0)

> **Goal:** Establish the WebRTC audio pipeline so a user can speak and hear the interviewer.

### US-001: As a user, I want to speak my answers out loud so I can practice realistic interview delivery
**Priority:** P0 | **ADR:** 011 | **Estimate:** 6d

#### Acceptance Criteria
- [ ] User's microphone audio is captured via `getUserMedia()` in Electron
- [ ] Audio is transmitted to OpenAI Realtime API via WebRTC
- [ ] Interviewer responses are played back through the user's speakers
- [ ] Voice-to-voice latency is <800ms (p50) in Exam Mode
- [ ] Session works continuously for ≥45 minutes without degradation

#### Requirements
| ID | Type | Requirement |
|----|------|-------------|
| R-001 | Functional | System captures mic audio using Opus codec via WebRTC |
| R-002 | Functional | System establishes WebRTC peer connection to OpenAI `/v1/realtime/sessions` |
| R-003 | Functional | Backend generates ephemeral client tokens (short-lived, scoped to session) |
| R-004 | Functional | Audio playback uses Web Audio API with <50ms decode-to-speaker |
| R-005 | Non-functional | Connection establishment completes in <3s |
| R-006 | Non-functional | Audio quality: Opus at 24kHz minimum sample rate |

#### Implementation tickets

**VOICE-001: WebRTC signaling service** (2d)
```
Module: voice/signaling.py (backend)
Dependencies: openai SDK, FastAPI

Create:
  POST /api/v2/voice/session/create
    Input: { session_config, persona_id, preset_id }
    Steps:
      1. Build Realtime API session config from persona/preset
      2. Call OpenAI POST /v1/realtime/sessions with:
         - model: "gpt-realtime-2"
         - voice: persona.voice_id (e.g., "alloy")
         - instructions: persona.system_prompt
         - tools: [submit_answer, request_hint, end_session]
         - input_audio_transcription: { model: "gpt-realtime-whisper" }
         - turn_detection: based on turn_taking_mode
      3. Receive ephemeral_key (valid ~60s)
      4. Create voice_sessions row in Postgres
      5. Return { ephemeral_key, session_id, ice_servers }
    
    shadcn components used: None (backend only)
```

**VOICE-002: Electron WebRTC client** (2d)
```
Module: src/renderer/voice/WebRTCManager.ts

Create class WebRTCManager:
  constructor(ephemeralKey, iceServers)
  
  async connect():
    1. Create RTCPeerConnection with ice_servers
    2. getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 24000 } })
    3. Add audio track to peer connection
    4. Create SDP offer
    5. Send offer to OpenAI Realtime API data channel setup
    6. Handle SDP answer
    7. ICE candidate exchange
    8. Set up data channel for Realtime API events
    
  onAudioTrack(track):
    1. Create MediaStream from remote track
    2. Attach to <audio> element for playback
    
  onDataChannelMessage(event):
    1. Parse Realtime API server event
    2. Route to appropriate handler:
       - "response.audio_transcript.delta" → transcript update
       - "conversation.item.input_audio_transcription.completed" → user transcript
       - "response.done" → log to ledger via backend SSE
       - "input_audio_buffer.speech_started" → update turn state
       - "input_audio_buffer.speech_stopped" → update turn state
    
  disconnect():
    1. Close peer connection
    2. Stop media tracks
    3. Notify backend session ended

  onConnectionStateChange(state):
    - "connected" → update UI
    - "disconnected" → trigger reconnect flow
    - "failed" → trigger error recovery

  shadcn components: <ConnectionStatus /> uses <Badge variant="outline">
    - Green: "Connected"  
    - Yellow: "Reconnecting..."
    - Red: "Disconnected"
```

**VOICE-003: Mic permission & audio setup** (1d)
```
Module: src/renderer/voice/AudioSetup.ts

Handles:
  1. Request mic permission (getUserMedia)
  2. Handle permission denied → show <AlertDialog> with instructions
  3. List available audio input devices
  4. Let user select preferred mic via <Select>
  5. Echo test: play back user's audio briefly for level check

Module: src/renderer/components/MicCheck.tsx

shadcn components:
  <Dialog> wrapper
    <Card> "Mic Check"
      <Select> device picker (populated from navigator.mediaDevices.enumerateDevices())
      <WaveformVisualizer> real-time waveform from selected mic
      <Progress> audio level meter
      <Badge variant="success"> "Mic working!" / <Badge variant="destructive"> "No audio detected"
      <Button> "Sounds good" / <Button variant="outline"> "Try again"
```

**VOICE-004: Fallback pipeline (Practice Mode)** (2d)
```
Module: voice/fallback.py (backend)
Module: src/renderer/voice/PracticeMode.ts (frontend)

Backend (Practice Mode pipeline):
  1. Receive audio chunk via WebSocket (not WebRTC — simpler for local)
  2. Pipe to faster-whisper (local) for STT
  3. Send transcribed text to T2/T3 model via gateway for response
  4. Pipe response text to Piper TTS (local) for audio
  5. Stream audio chunks back to Electron via WebSocket

Frontend:
  1. Capture mic via getUserMedia() (same as Exam Mode)
  2. Send audio chunks via WebSocket to backend (not WebRTC)
  3. Receive audio chunks, play via Web Audio API
  4. Display transcript (same <TranscriptPanel /> component)

Latency budget (Practice Mode):
  Whisper STT: ~500ms
  LLM inference: ~800ms (T2 streaming)
  Piper TTS: ~300ms
  Network (local): ~50ms
  Total: ~1.5–2.5s (acceptable for practice)

shadcn components: Same UI as Exam Mode, with <Badge> "Practice Mode" indicator
```

---

### US-002: As a user, I want to see the cost of my session so I don't get surprised bills
**Priority:** P0 | **ADR:** 004, 009 | **Estimate:** 1d

#### Acceptance Criteria
- [ ] Exam Mode shows estimated cost before session starts
- [ ] Live cost counter updates during session (every 30s)
- [ ] Warning notification at 30 minutes
- [ ] Hard stop at 60 minutes with graceful session end

#### Requirements
| ID | Type | Requirement |
|----|------|-------------|
| R-007 | Functional | Cost estimate displayed in LOBBY based on preset duration |
| R-008 | Functional | Live cost updates from `model_calls` ledger via SSE |
| R-009 | Functional | `<Toast>` warning at 30 minutes with option to continue or end |
| R-010 | Functional | Auto-transition to WRAP_UP at 60 minutes |

#### Implementation tickets

**VOICE-005: Cost tracking & display** (1d)
```
Backend: voice/cost.py
  - calculate_estimate(preset) → { min_cost, max_cost, per_minute }
  - GET /api/v2/voice/session/{id}/cost → current running cost

Frontend: src/renderer/components/CostIndicator.tsx
  shadcn components:
    <Badge variant="secondary"> "$4.20" (running cost)
    <Tooltip> "Exam Mode: ~$0.30/min • Practice Mode: Free"
    
  At 30 min: <Toast> via <Sonner>
    "You've been interviewing for 30 minutes (~$9.00). Continue?"
    [Continue] [End Session]
    
  At 55 min: <Toast variant="warning">
    "Session will end in 5 minutes (60-min limit)"
    
  At 60 min: Auto-trigger WRAP_UP state transition
```

---

## Epic 2: Interview State Machine (P0)

> **Goal:** Orchestrate the interview lifecycle with deterministic state transitions and error recovery.

### US-003: As a user, I want the interview to flow naturally through introduction, questions, and debrief like a real interview
**Priority:** P0 | **ADR:** 017 | **Estimate:** 3d

#### Acceptance Criteria
- [ ] Interview progresses through all states: LOBBY → INTRO → QA loop → WRAP_UP → DEBRIEF → ENDED
- [ ] Each state has a distinct UI and appropriate controls
- [ ] State transitions are visible via `<StateBreadcrumb />`
- [ ] Current state persists to DB (crash recovery within 5 min)
- [ ] Error recovery handles connection drops without losing progress

#### Requirements
| ID | Type | Requirement |
|----|------|-------------|
| R-011 | Functional | State machine with 10 states as defined in ADR-017 |
| R-012 | Functional | State persisted to `voice_sessions.current_state` on every transition |
| R-013 | Functional | ERROR_RECOVERY state: 3 reconnect attempts → text fallback → end |
| R-014 | Functional | DEBRIEF triggers T3 evaluation on full transcript |
| R-015 | Non-functional | State transition latency <50ms |
| R-016 | Non-functional | Crash recovery: resume from persisted state if app restarts within 5 min |

#### Implementation tickets

**STATE-001: State machine core** (2d)
```
Module: voice/state_machine.py

class InterviewState(Enum):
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

class InterviewStateMachine:
    TRANSITIONS = {
        LOBBY: [INTRO],
        INTRO: [QUESTION_ASKED],
        QUESTION_ASKED: [CANDIDATE_ANSWERING],
        CANDIDATE_ANSWERING: [FOLLOW_UP, TRANSITION],
        FOLLOW_UP: [CANDIDATE_ANSWERING, TRANSITION],  # loop for depth
        TRANSITION: [QUESTION_ASKED, WRAP_UP],  # next Q or last Q done
        WRAP_UP: [DEBRIEF],
        DEBRIEF: [SESSION_ENDED],
        # ERROR_RECOVERY can transition TO any state (resume) or SESSION_ENDED
        # Any active state can transition TO ERROR_RECOVERY
    }
    
    def transition(self, to_state, context):
        if to_state not in self.TRANSITIONS[self.current]:
            if to_state != ERROR_RECOVERY:
                raise InvalidTransition(f"{self.current} → {to_state}")
        self.current = to_state
        self._persist(to_state, context)
        self._emit_sse(to_state, context)
        
    def _persist(self, state, context):
        # Write to voice_sessions.current_state + voice_sessions.state_context
        # state_context is JSON with: question_index, follow_up_depth, timestamp
        
    def _emit_sse(self, state, context):
        # Push SSE event: { type: "state_change", state, context, timestamp }
```

**STATE-002: Error recovery handler** (1d)
```
Module: voice/error_recovery.py

class ErrorRecoveryHandler:
    MAX_RECONNECT_ATTEMPTS = 3
    BACKOFF_BASE_MS = 1000  # 1s, 2s, 4s
    RECOVERY_WINDOW_SECONDS = 300  # 5 min
    
    async def handle_connection_drop(self, session_id):
        for attempt in range(self.MAX_RECONNECT_ATTEMPTS):
            try:
                new_token = await self.signaling.create_new_token(session_id)
                return ReconnectResult(success=True, token=new_token)
            except Exception:
                await sleep(BACKOFF_BASE_MS * 2**attempt)
        return ReconnectResult(success=False, fallback="text_mode")
    
    async def handle_mic_error(self, session_id):
        # Pause state machine, emit SSE with mic_error type
        # Frontend shows <AlertDialog> with re-request permission option
        
    async def handle_api_error(self, session_id, error):
        # Switch to Practice Mode fallback pipeline
        # Emit SSE: { type: "mode_switch", from: "exam", to: "practice", reason: error }

Frontend: src/renderer/components/ErrorRecovery.tsx
  shadcn components:
    <AlertDialog>
      "Connection lost. Reconnecting... (attempt 2/3)"
      <Progress> with animation
      
    On failure:
    <AlertDialog>
      "Unable to reconnect. Your transcript is saved."
      <Button> "Continue in Text Mode"
      <Button variant="outline"> "End Session"
```

**STATE-003: State breadcrumb UI** (0.5d)
```
Module: src/renderer/components/StateBreadcrumb.tsx

shadcn components:
  Horizontal row of <Badge> components:
    <Badge variant="outline" className="opacity-50">Intro</Badge>  ← completed
    <Badge variant="outline" className="opacity-50">Q1</Badge>     ← completed
    <Badge variant="default">Q2 — Answering</Badge>                ← active (highlighted)
    <Badge variant="outline" className="opacity-30">Q3</Badge>     ← upcoming
    <Badge variant="outline" className="opacity-30">Wrap-up</Badge>
    <Badge variant="outline" className="opacity-30">Debrief</Badge>

  Active state pulses with CSS animation
  Completed states show ✓ icon
```

---

## Epic 3: Turn-Taking Controls (P0→P1)

> **Goal:** Give users control over when they speak and when the interviewer responds.

### US-004: As a user, I want to hold a button to talk so I have full control over when I'm speaking
**Priority:** P0 | **ADR:** 014 | **Estimate:** 1.5d

#### Acceptance Criteria
- [ ] Holding spacebar or clicking mic button activates mic (visual indicator: pulsing red)
- [ ] Releasing signals turn end; interviewer begins responding within <800ms
- [ ] Works reliably for holds of 1s to 5min
- [ ] Keyboard shortcut works even when focus is on other elements

#### Implementation tickets

**TURN-001: Push-to-talk implementation** (1d)
```
Module: src/renderer/voice/TurnManager.ts

class TurnManager {
    mode: "ptt" | "vad" | "manual"
    
    // PTT mode
    onKeyDown(e: KeyboardEvent):
        if e.code === "Space" && !this.isHolding:
            this.isHolding = true
            this.startSpeaking()  // unmute mic track, send input_audio_buffer.commit on release
            
    onKeyUp(e: KeyboardEvent):
        if e.code === "Space" && this.isHolding:
            this.isHolding = false
            this.endSpeaking()  // send conversation.item.create to signal turn end
}

Frontend: src/renderer/components/TurnKeyBar.tsx
  shadcn components:
    <div className="flex gap-2 items-center">
      <Button 
        variant={isHolding ? "destructive" : "default"}
        onPointerDown={startSpeaking}
        onPointerUp={endSpeaking}
      >
        <Mic /> {isHolding ? "Speaking..." : "Hold to Talk"}
      </Button>
      <Tooltip> "Or hold Spacebar" </Tooltip>
    </div>
    
    When holding: <VoiceOrb /> pulses red
    When not holding: <VoiceOrb /> is idle/blue
```

**TURN-002: Turn-key mode selector** (0.5d)
```
Module: src/renderer/components/TurnKeyBar.tsx (extended)

shadcn components:
  <ToggleGroup type="single" value={turnMode} onValueChange={setTurnMode}>
    <ToggleGroupItem value="ptt">
      <Mic /> Push-to-Talk
    </ToggleGroupItem>
    <ToggleGroupItem value="vad" disabled={phase !== "P1"}>
      <AudioWaveform /> Auto-detect
    </ToggleGroupItem>
    <ToggleGroupItem value="manual" disabled={phase !== "P2"}>
      <Hand /> Manual
    </ToggleGroupItem>
  </ToggleGroup>
  
  Disabled modes show <Tooltip> "Coming soon"
```

### US-005: As a user, I want the system to automatically detect when I'm done speaking so conversation flows naturally
**Priority:** P1 | **ADR:** 014 | **Estimate:** 2.5d

#### Acceptance Criteria
- [ ] VAD correctly detects end-of-speech with <3% false turn-end rate
- [ ] Configurable silence duration (500–5000ms) via settings
- [ ] "Thinking time" mode extends silence tolerance to 15–60s for system design questions
- [ ] User can interrupt (barge-in) the interviewer mid-sentence
- [ ] Interrupted audio fades out smoothly (200ms fade)

#### Implementation tickets

**TURN-003: VAD configuration** (1d)
```
Backend: voice/turn_detection.py

def build_vad_config(preset, state):
    base_config = {
        "type": "server_vad",
        "threshold": preset.vad_threshold or 0.5,
        "prefix_padding_ms": 300,
        "silence_duration_ms": preset.silence_duration_ms or 1500,
    }
    
    # Thinking-time override when in CANDIDATE_ANSWERING state
    if state == InterviewState.CANDIDATE_ANSWERING:
        base_config["silence_duration_ms"] = max(
            base_config["silence_duration_ms"],
            preset.thinking_time_ms or 15000  # 15s default
        )
    
    return base_config

Frontend settings in <PresetBuilder>:
  shadcn components:
    <Slider 
      label="Silence before turn end"
      min={500} max={5000} step={100}
      defaultValue={1500}
    />
    <Slider
      label="Thinking time (system design)"
      min={5000} max={60000} step={5000}  
      defaultValue={15000}
    />
    
  "Still thinking" indicator:
    When in CANDIDATE_ANSWERING and silence >3s:
    <Badge variant="outline" className="animate-pulse">
      Still listening... (tap spacebar when ready)
    </Badge>
```

**TURN-004: Barge-in (interruption handling)** (1d)
```
Module: src/renderer/voice/TurnManager.ts (extended)

// When Realtime API sends "input_audio_buffer.speech_started" 
// while interviewer is speaking:
onBargeIn():
    1. Send "response.cancel" to Realtime API data channel
       → Truncates current interviewer response
    2. Fade out interviewer audio (200ms linear fade via GainNode)
    3. Update state: QUESTION_ASKED → CANDIDATE_ANSWERING
    4. Log barge-in event for analytics

Frontend feedback:
  <VoiceOrb /> transitions from blue (interviewer speaking) 
  to red (user speaking) with smooth color transition
```

**TURN-005: Thinking-time UX** (0.5d)
```
Module: src/renderer/components/ThinkingTimer.tsx

shadcn components:
  When state === CANDIDATE_ANSWERING && silence > 3s:
    <Card className="fixed bottom-4 right-4 p-3 animate-in slide-in-from-bottom">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="animate-pulse">🤔</Badge>
        <span className="text-sm text-muted-foreground">
          Take your time — {remainingThinkingTime}s
        </span>
        <Progress value={(elapsed / thinkingTimeMax) * 100} />
      </div>
    </Card>
    
  When thinking time exhausted:
    <Toast> "Ready to answer? Hold spacebar to speak, or I'll move on."
```

---

## Epic 4: Real-Time Transcription (P0)

> **Goal:** Display what both parties said, in real-time, with speaker labels.

### US-006: As a user, I want to see a live transcript of the conversation so I can verify what was heard
**Priority:** P0 | **ADR:** 018 | **Estimate:** 2d

#### Acceptance Criteria
- [ ] Both interviewer and candidate speech appear in real-time with speaker labels
- [ ] Transcript auto-scrolls but can be scroll-locked by the user
- [ ] Timestamps show elapsed session time
- [ ] Technical terms (Kubernetes, idempotency, etc.) are transcribed correctly >92% of the time
- [ ] Transcript is persisted to Postgres with <2s write delay

#### Implementation tickets

**TRANS-001: Transcript event handler** (0.5d)
```
Module: src/renderer/voice/TranscriptManager.ts

class TranscriptManager {
    segments: TranscriptSegment[] = []
    
    handleRealtimeEvent(event):
        switch(event.type):
            case "response.audio_transcript.delta":
                // Interviewer speech delta
                this.appendDelta("interviewer", event.delta)
                
            case "conversation.item.input_audio_transcription.completed":
                // Candidate speech completed
                this.finalizeSegment("candidate", event.transcript)
                
            case "response.audio_transcript.done":
                // Interviewer speech completed  
                this.finalizeSegment("interviewer", event.transcript)
    
    appendDelta(speaker, delta):
        // Update last segment if same speaker, or create new
        // Emit React state update for live rendering
        
    finalizeSegment(speaker, text):
        // Mark segment as final (no more deltas)
        // POST to backend: /api/v2/voice/transcript/segment
}

Backend: voice/transcript.py
    POST /api/v2/voice/transcript/segment
    Buffered write: collect segments in memory, flush to 
    voice_transcripts table every 2 seconds
```

**TRANS-002: Transcript panel component** (1d)
```
Module: src/renderer/components/TranscriptPanel.tsx

shadcn components:
  <Card className="h-full flex flex-col">
    <div className="flex justify-between p-3 border-b">
      <h3 className="font-semibold">Live Transcript</h3>
      <Toggle pressed={scrollLocked} onPressedChange={setScrollLocked}>
        <Pin /> {scrollLocked ? "Scroll locked" : "Auto-scroll"}
      </Toggle>
    </div>
    
    <ScrollArea ref={scrollRef} className="flex-1 p-4">
      {segments.map(seg => (
        <div key={seg.id} className="mb-3">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={seg.speaker === "interviewer" ? "secondary" : "default"}>
              {seg.speaker === "interviewer" ? "🎤 Interviewer" : "👤 You"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {formatTime(seg.startMs)}
            </span>
          </div>
          <p className={seg.isFinal ? "" : "text-muted-foreground italic"}>
            {seg.text}
            {!seg.isFinal && <span className="animate-pulse">▊</span>}
          </p>
        </div>
      ))}
    </ScrollArea>
  </Card>
```

**TRANS-003: Post-session transcript correction** (0.5d)
```
Module: src/renderer/components/TranscriptCorrection.tsx

Available in DEBRIEF and session history views.

shadcn components:
  On hover over transcript segment:
    <Popover>
      <PopoverTrigger><Button variant="ghost" size="sm"><Pencil /></Button></PopoverTrigger>
      <PopoverContent>
        <Textarea defaultValue={segment.text} />
        <Button onClick={submitCorrection}>Save correction</Button>
      </PopoverContent>
    </Popover>
    
  Backend: POST /api/v2/voice/transcript/correct
    { segment_id, original_text, corrected_text }
    → Saves to transcript_corrections table
    → Offers to re-evaluate affected question
```

---

## Epic 5: Human-Like Response Engine (P1)

> **Goal:** Make the interviewer feel like a person, not a bot.

### US-007: As a user, I want the interviewer to sound natural and vary their tone based on the conversation context
**Priority:** P1 | **ADR:** 015 | **Estimate:** 3d

#### Acceptance Criteria
- [ ] Interviewer voice matches selected persona (warm/neutral/formal)
- [ ] Response pacing varies: 500ms pause after strong answer, 1500ms after weak answer
- [ ] Interviewer uses contractions, natural phrasing, never lists things "1, 2, 3" when speaking
- [ ] No "as an AI" or meta-acknowledgments
- [ ] Tone shifts between interview phases (casual intro → probing deep-dive → warm wrap-up)

#### Implementation tickets

**HUMAN-001: Voice persona mapping** (0.5d)
```
Backend: voice/persona_voice.py

VOICE_MAP = {
    "supportive-mentor": {"voice": "nova", "speed": 1.0},
    "neutral-professional": {"voice": "alloy", "speed": 1.0},
    "tough-griller": {"voice": "onyx", "speed": 0.95},
    "poker-face": {"voice": "echo", "speed": 0.9},
}

def get_voice_config(persona):
    return VOICE_MAP[persona.personality]
```

**HUMAN-002: Phase-aware system prompts** (1d)
```
Backend: voice/prompts/

Create versioned prompt files:
  prompts/interviewer_base_v1.md
  prompts/phase_intro_v1.md
  prompts/phase_questioning_v1.md
  prompts/phase_followup_v1.md
  prompts/phase_wrapup_v1.md
  prompts/phase_debrief_v1.md

System prompt composition:
  system_prompt = render(
      base=interviewer_base_v1,
      persona=persona_config,
      phase=current_phase_prompt,
      question_context=current_question,
      session_context={ question_index, total_questions, time_remaining }
  )

Update Realtime API session instructions on each state transition:
  session.update({ instructions: new_system_prompt })
```

**HUMAN-003: Response pacing engine** (1d)
```
Backend: voice/pacing.py

class PacingEngine:
    def calculate_pause_ms(self, answer_quality_signal, phase):
        """Determine how long interviewer pauses before responding."""
        if phase == "intro":
            return 300  # Quick, welcoming
        
        base = 800  # Default conversational gap
        
        if answer_quality_signal == "strong":
            return base + 200  # Brief pause, then acknowledge
        elif answer_quality_signal == "weak":
            return base + 700  # Longer, "considering" pause
        elif answer_quality_signal == "confused":
            return base + 400  # Medium, then offer help
        
        return base
    
    def get_transition_phrase(self, from_state, answer_quality):
        """Natural transitions between questions."""
        phrases = {
            "strong": [
                "That's a solid approach. Let me shift gears a bit...",
                "Good thinking. Here's another scenario for you...",
                "I like how you broke that down. Moving on...",
            ],
            "weak": [
                "Okay. Let me try a different angle...",
                "Alright, let's move to the next one...",
                "Hmm, let's come back to that. Next question...",
            ],
        }
        return random.choice(phrases[answer_quality])

Implementation in Realtime API:
  The pacing is achieved by including timing instructions in the system prompt:
  "After the candidate finishes answering, pause for about {pause_ms/1000} seconds
   before responding. Start with: '{transition_phrase}'"
```

**HUMAN-004: Anti-robotic safeguards** (0.5d)
```
Backend: voice/prompts/interviewer_base_v1.md

Add to base system prompt:

  NEVER do the following:
  - Say "as an AI" or "as a language model" or any meta-acknowledgment
  - List items as "1, 2, 3" or "first, second, third" — use natural transitions
  - Repeat the same acknowledgment phrase twice in a row
  - Use overly formal language unless the persona is "enterprise-structured"
  - Say "great question" — interviewers ask the questions, candidates answer
  
  ALWAYS do the following:
  - Use contractions ("I'd", "you're", "that's")
  - Vary sentence length (mix short and long)
  - Occasionally use filler-like transitions ("So...", "Hmm, okay...")
  - Reference specifics from the candidate's answer, not generic praise
  - If the candidate asks you a clarifying question, answer it naturally
    before redirecting back to the interview

Validation: 
  Golden set test: run 10 mock sessions, grep output for banned phrases
  Add to eval harness: banned_phrase_check(transcript) → pass/fail
```

---

## Epic 6: Interviewer Personas & Presets (P1)

> **Goal:** Let users configure who interviews them and how.

### US-008: As a user, I want to choose from preset interview scenarios so I can practice for specific companies and roles
**Priority:** P1 | **ADR:** 016 | **Estimate:** 3.5d

#### Acceptance Criteria
- [ ] 4 default presets available out of the box
- [ ] Custom preset builder with all configurable dimensions
- [ ] Presets persist between sessions
- [ ] Preset selection visible in LOBBY with preview of what the interview will be like

### US-009: As a nervous first-timer, I want a supportive interviewer persona so I can build confidence gradually
**Priority:** P1 | **ADR:** 016 | **Estimate:** (included in US-008)

#### Acceptance Criteria
- [ ] "Supportive mentor" persona gives encouragement and hints when I'm stuck
- [ ] "Quick Behavioral Warmup" preset uses easy questions with long thinking time
- [ ] Persona personality is clearly communicated in the LOBBY preview

#### Implementation tickets

**PERSONA-001: Persona data model & defaults** (1d)
```
Backend: voice/personas.py

Alembic migration: create interviewer_personas table
  id, name, culture, seniority, personality, 
  voice_id, system_prompt_template, followup_rules,
  pacing_config, created_at, is_default

Seed 4 default personas matching the 4 presets:
  1. "Alex" — big-tech, senior-bar-raiser, neutral-professional, alloy
  2. "Jordan" — big-tech, senior-bar-raiser, tough-griller, onyx
  3. "Sam" — startup, staff-plus, supportive-mentor, nova
  4. "Morgan" — startup, mid-level, supportive-mentor, shimmer
```

**PERSONA-002: Preset data model & defaults** (0.5d)
```
Backend: voice/presets.py

Alembic migration: create session_presets table
  id, name, version, persona_id, question_types (JSONB),
  duration_minutes, question_count, max_followup_depth,
  difficulty_curve, turn_taking_mode, session_mode,
  coaching_signals_enabled, vad_threshold, silence_duration_ms,
  thinking_time_ms, is_default, created_at

Seed 4 default presets:
  presets/big_tech_system_design.json
  presets/leadership_behavioral.json  
  presets/startup_deep_dive.json
  presets/behavioral_warmup.json

CRUD endpoints:
  GET    /api/v2/presets            → list all (default + custom)
  GET    /api/v2/presets/{id}       → single preset
  POST   /api/v2/presets            → create custom
  PUT    /api/v2/presets/{id}       → update custom (not default)
  DELETE /api/v2/presets/{id}       → delete custom (not default)
```

**PERSONA-003: Persona picker UI** (1d)
```
Module: src/renderer/components/PersonaPicker.tsx

shadcn components:
  <Command> (command palette style)
    <CommandInput placeholder="Search presets..." />
    <CommandList>
      <CommandGroup heading="Quick Start">
        <CommandItem>
          <Avatar> <AvatarFallback>A</AvatarFallback> </Avatar>
          <div>
            <p className="font-medium">Big Tech System Design — 45min</p>
            <p className="text-sm text-muted-foreground">
              Alex • Senior bar-raiser • Neutral professional
            </p>
          </div>
          <Badge variant="secondary">Exam</Badge>
        </CommandItem>
        ...
      </CommandGroup>
      <CommandGroup heading="Custom Presets">
        <CommandItem onClick={openBuilder}>
          <Plus /> Create custom preset...
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
```

**PERSONA-004: Custom preset builder UI** (1d)
```
Module: src/renderer/components/PresetBuilder.tsx

shadcn components:
  <Sheet side="right" className="w-[450px]">
    <SheetHeader>
      <SheetTitle>Build Custom Interview</SheetTitle>
    </SheetHeader>
    <SheetContent>
      <div className="space-y-6">
        
        <section> <!-- Persona -->
          <Label>Company Culture</Label>
          <Select>
            <SelectItem value="big-tech-formal">Big Tech / Formal</SelectItem>
            <SelectItem value="startup-casual">Startup / Casual</SelectItem>
            <SelectItem value="enterprise-structured">Enterprise</SelectItem>
          </Select>
          
          <Label>Seniority Level</Label>
          <Select> junior-screen | mid-level | senior-bar-raiser | staff-plus | vp-level </Select>
          
          <Label>Personality</Label>
          <ToggleGroup type="single">
            <ToggleGroupItem value="supportive-mentor">😊 Supportive</ToggleGroupItem>
            <ToggleGroupItem value="neutral-professional">😐 Neutral</ToggleGroupItem>
            <ToggleGroupItem value="tough-griller">😤 Tough</ToggleGroupItem>
            <ToggleGroupItem value="poker-face">🃏 Poker-face</ToggleGroupItem>
          </ToggleGroup>
        </section>
        
        <Separator />
        
        <section> <!-- Session Config -->
          <Label>Question Types</Label>
          <ToggleGroup type="multiple">
            <ToggleGroupItem value="system-design">System Design</ToggleGroupItem>
            <ToggleGroupItem value="behavioral">Behavioral</ToggleGroupItem>
            <ToggleGroupItem value="coding-conceptual">Coding</ToggleGroupItem>
            <ToggleGroupItem value="project-deep-dive">Project</ToggleGroupItem>
          </ToggleGroup>
          
          <Label>Duration: {duration} min</Label>
          <Slider min={15} max={90} step={5} value={[duration]} />
          
          <Label>Questions: {questionCount}</Label>
          <Slider min={3} max={15} step={1} value={[questionCount]} />
          
          <Label>Follow-up depth: {followupDepth}</Label>
          <Slider min={0} max={5} step={1} value={[followupDepth]} />
          
          <Label>Difficulty</Label>
          <Select> fixed | escalating | random </Select>
        </section>
        
        <Separator />
        
        <section> <!-- Mode -->
          <div className="flex items-center justify-between">
            <Label>Session Mode</Label>
            <ToggleGroup type="single">
              <ToggleGroupItem value="practice">Practice (Free)</ToggleGroupItem>
              <ToggleGroupItem value="exam">Exam ($$$)</ToggleGroupItem>
            </ToggleGroup>
          </div>
          
          <div className="flex items-center justify-between">
            <Label>Turn-taking</Label>
            <ToggleGroup type="single">
              <ToggleGroupItem value="ptt">Push-to-Talk</ToggleGroupItem>
              <ToggleGroupItem value="vad">Auto-detect</ToggleGroupItem>
            </ToggleGroup>
          </div>
          
          <div className="flex items-center justify-between">
            <Label>Coaching signals</Label>
            <Switch />
          </div>
        </section>
        
        <Separator />
        
        <div className="flex gap-2">
          <Input placeholder="Preset name..." />
          <Button>Save Preset</Button>
        </div>
        
        <CostIndicator preset={builtPreset} />
        
      </div>
    </SheetContent>
  </Sheet>
```

---

## Epic 7: Live Coaching Signals (P2)

> **Goal:** Real-time feedback on communication habits during the interview.

### US-010: As a user, I want to see how many filler words I'm using so I can reduce them over time
**Priority:** P2 | **ADR:** 019 | **Estimate:** 2.5d

### US-011: As a user, I want the interviewer to push back on my answers sometimes so I can practice under pressure
**Priority:** P2 | **ADR:** 019 | **Estimate:** 2d

#### Acceptance Criteria (US-010)
- [ ] Filler words ("um", "uh", "like", "you know", "basically", "actually", "so yeah") detected with >95% precision
- [ ] Running count and per-minute rate displayed in coaching panel
- [ ] Panel is collapsible and only visible when coaching is enabled in preset

#### Acceptance Criteria (US-011)
- [ ] Interviewer challenges candidate ~1 per 3 questions with natural pushback
- [ ] Deliberate uncomfortable silence after weak answers (3–4s)
- [ ] Time pressure with audible tick at 1 minute remaining

#### Implementation tickets

**COACH-001: Filler word detector** (1d)
```
Module: src/renderer/coaching/FillerDetector.ts

const FILLER_PATTERNS = [
    /\b(um+|uh+|uhh+)\b/gi,
    /\b(like)\b/gi,  // context-aware: skip "I like React" patterns
    /\b(you know)\b/gi,
    /\b(basically|actually|literally)\b/gi,
    /\b(so yeah|yeah so|I mean)\b/gi,
];

class FillerDetector {
    count = 0
    perMinuteRate = 0
    startTime: number
    
    analyze(transcriptSegment: string): FillerResult {
        const matches = FILLER_PATTERNS.flatMap(p => 
            [...transcriptSegment.matchAll(p)]
        )
        this.count += matches.length
        this.perMinuteRate = this.count / this.elapsedMinutes
        return { count: this.count, rate: this.perMinuteRate, matches }
    }
}

Context-aware filtering:
  - "like" preceded by "I", "would", "don't" → NOT a filler
  - "like" preceded by pause/comma or standalone → IS a filler
  - Implemented as simple lookbehind regex
```

**COACH-002: Speaking pace gauge** (0.5d)
```
Module: src/renderer/coaching/PaceTracker.ts

class PaceTracker {
    wordCount = 0
    speakingMs = 0  // excludes silence >3s
    
    update(segment: TranscriptSegment) {
        this.wordCount += segment.text.split(/\s+/).length
        this.speakingMs += segment.endMs - segment.startMs
    }
    
    get wpm(): number {
        return (this.wordCount / this.speakingMs) * 60000
    }
    
    get zone(): "slow" | "good" | "fast" {
        if (this.wpm < 100) return "slow"
        if (this.wpm > 200) return "fast"
        return "good"
    }
}
```

**COACH-003: Coaching panel component** (1d)
```
Module: src/renderer/components/CoachingPanel.tsx

shadcn components:
  <Collapsible open={coachingEnabled}>
    <CollapsibleTrigger>
      <Button variant="ghost" size="sm">
        <ChevronDown /> Coaching
        {fillerCount > 0 && <Badge variant="secondary">{fillerCount}</Badge>}
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <Card className="space-y-3 p-4">
        
        <!-- Filler counter -->
        <div className="flex justify-between items-center">
          <span className="text-sm">Filler words</span>
          <div className="flex items-center gap-2">
            <Badge variant={fillerRate > 3 ? "destructive" : "secondary"}>
              {fillerCount} ({fillerRate.toFixed(1)}/min)
            </Badge>
          </div>
        </div>
        
        <!-- Pace gauge -->
        <div className="flex justify-between items-center">
          <span className="text-sm">Speaking pace</span>
          <Badge variant={
            pace.zone === "good" ? "default" :
            pace.zone === "slow" ? "outline" : "destructive"
          }>
            {pace.wpm} WPM
          </Badge>
        </div>
        <Progress 
          value={(pace.wpm / 250) * 100}
          className={pace.zone === "good" ? "bg-green-100" : "bg-red-100"}
        />
        
        <!-- Structure flag -->
        {!isStructured && elapsedSeconds > 30 && (
          <div className="p-2 bg-amber-50 rounded text-sm">
            💡 Try structuring: Situation → Task → Action → Result
          </div>
        )}
        
        <!-- Time remaining -->
        <div className="flex justify-between items-center">
          <span className="text-sm">Time left</span>
          <Badge variant={timeRemaining < 60 ? "destructive" : "outline"}>
            {formatTime(timeRemaining)}
          </Badge>
        </div>
        
      </Card>
    </CollapsibleContent>
  </Collapsible>
```

**COACH-004: Pressure simulation prompts** (1d)
```
Backend: voice/prompts/pressure_v1.md

System prompt modifier (appended when pressure simulation enabled):

  PRESSURE BEHAVIORS:
  
  1. PUSHBACK (use ~1 per 3 questions, naturally):
     After the candidate makes a definitive claim, occasionally respond:
     - "Interesting. What if the traffic was 100x what you estimated?"
     - "Are you sure that's the right tradeoff? What about [alternative]?"
     - "I'm not fully convinced. Can you walk me through the math?"
     
  2. SILENCE PRESSURE (use after weak/short answers):
     When the candidate gives a short or vague answer, pause for 3-4 seconds
     before responding. Let the silence hang. Then say something like:
     - "...anything else you'd add to that?"
     - "Hmm. Okay."
     (Do NOT fill the silence with filler phrases)
     
  3. TIME PRESSURE:
     When approaching the time limit for a question, say:
     - "We've got about a minute left on this one, so let me ask..."
     - "I want to be respectful of time — can you summarize your approach?"

Difficulty escalation (post-turn, not real-time):
  After each answer, backend evaluates via T1 quick-score.
  If score >= 4: next question is one difficulty level harder.
  If score <= 2: maintain current difficulty (no hand-holding in pressure mode).
  
  Implemented in voice/difficulty.py:
    def adjust_difficulty(current_level, scores_so_far):
        recent_avg = mean(scores_so_far[-3:])
        if recent_avg >= 4.0:
            return min(current_level + 1, 5)
        return current_level
```

---

## Epic 8: Session Recording & Post-Mortem (P2)

> **Goal:** Let users review their performance, track improvement, and get a hiring recommendation.

### US-012: As a user, I want to re-listen to my interview sessions so I can hear how I actually sounded
**Priority:** P2 | **ADR:** 020 | **Estimate:** 5d

#### Acceptance Criteria
- [ ] Audio recorded locally as Opus-in-WebM
- [ ] Recording encrypted at rest (AES-256)
- [ ] Playback with transcript sync, score overlays, and speed control
- [ ] Storage capped at 5GB with oldest-first cleanup
- [ ] Recording is opt-in (separate from mic consent)

#### Implementation tickets

**RECORD-001: Audio capture & encryption** (1.5d)
```
Module: src/renderer/voice/Recorder.ts

class SessionRecorder {
    private recorder: MediaRecorder
    private chunks: Blob[] = []
    
    start(stream: MediaStream) {
        this.recorder = new MediaRecorder(stream, {
            mimeType: "audio/webm;codecs=opus",
            audioBitsPerSecond: 64000  // ~0.5MB/min
        })
        this.recorder.ondataavailable = (e) => this.chunks.push(e.data)
        this.recorder.start(1000)  // chunk every 1s
    }
    
    async stop(): Promise<string> {
        this.recorder.stop()
        const blob = new Blob(this.chunks, { type: "audio/webm" })
        const arrayBuffer = await blob.arrayBuffer()
        
        // Encrypt with AES-256-GCM
        const key = await this.deriveKey()  // from Electron keychain
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const encrypted = await crypto.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            arrayBuffer
        )
        
        const filePath = path.join(RECORDINGS_DIR, `${sessionId}.enc.webm`)
        await fs.writeFile(filePath, Buffer.concat([iv, encrypted]))
        return filePath
    }
    
    deriveKey(): Promise<CryptoKey> {
        // Use Electron safeStorage or OS keychain
        const secret = safeStorage.decryptString(storedSecret)
        return crypto.subtle.importKey(...)
    }
}

Storage management:
  On save, check total RECORDINGS_DIR size.
  If > maxStorage (5GB default from settings):
    Sort by date, delete oldest until under limit.
    Show <Toast> "Deleted {n} old recordings to free space"
```

**RECORD-002: Session event timeline** (0.5d)
```
Module: voice/events.py (backend)

Every state transition, coaching signal, and score is logged as a timeline event:

class SessionEventLog:
    def log(self, session_id, event_type, data, timestamp_ms):
        coaching_events.insert({
            session_id,
            event_type,  # "state_change" | "filler" | "score" | "barge_in" | "pushback"
            data,        # JSON payload
            timestamp_ms
        })

Timeline JSON exported for playback:
  GET /api/v2/sessions/{id}/timeline
  Returns: [
    { t: 0, type: "state_change", data: { state: "INTRO" } },
    { t: 15000, type: "state_change", data: { state: "QUESTION_ASKED", q: 1 } },
    { t: 18000, type: "state_change", data: { state: "CANDIDATE_ANSWERING" } },
    { t: 45000, type: "filler", data: { word: "um", count: 1 } },
    ...
  ]
```

**RECORD-003: Playback UI with transcript sync** (2d)
```
Module: src/renderer/components/SessionPlayback.tsx

shadcn components:
  <Card className="flex flex-col h-full">
    
    <!-- Audio controls -->
    <div className="flex items-center gap-3 p-4 border-b">
      <Button variant="ghost" onClick={togglePlay}>
        {playing ? <Pause /> : <Play />}
      </Button>
      
      <Slider 
        value={[currentTime]}
        max={duration}
        onValueChange={([t]) => seek(t)}
        className="flex-1"
      />
      
      <span className="text-sm font-mono w-24">
        {formatTime(currentTime)} / {formatTime(duration)}
      </span>
      
      <Select value={speed} onValueChange={setSpeed}>
        <SelectItem value="0.5">0.5x</SelectItem>
        <SelectItem value="1">1x</SelectItem>
        <SelectItem value="1.5">1.5x</SelectItem>
        <SelectItem value="2">2x</SelectItem>
      </Select>
    </div>
    
    <!-- Question jump bar -->
    <div className="flex gap-1 p-2 border-b overflow-x-auto">
      {questions.map((q, i) => (
        <Button 
          variant={activeQ === i ? "default" : "outline"} 
          size="sm"
          onClick={() => seekToQuestion(i)}
        >
          Q{i+1}
          <Badge variant="secondary" className="ml-1">{q.score}/5</Badge>
        </Button>
      ))}
    </div>
    
    <!-- Synced transcript -->
    <TranscriptPanel 
      segments={transcript}
      currentTimeMs={currentTime * 1000}
      highlightActive={true}  <!-- highlights segment playing now -->
    />
    
  </Card>
```

**RECORD-004: Post-mortem report generation** (1d)
```
Backend: voice/postmortem.py

class PostMortemGenerator:
    async def generate(self, session_id):
        session = await self.get_session(session_id)
        transcript = await self.get_transcript(session_id)
        evaluations = await self.get_evaluations(session_id)
        coaching = await self.get_coaching_events(session_id)
        history = await self.get_session_history(session.user_id, limit=10)
        
        # Voice analytics
        voice_analytics = {
            "avg_wpm": mean([c.wpm for c in coaching if c.type == "pace"]),
            "total_fillers": sum([c.count for c in coaching if c.type == "filler"]),
            "filler_rate": ...,
            "silence_ratio": ...,
        }
        
        # Trend comparison
        trend = {
            "previous_scores": [s.overall_score for s in history],
            "improvement_pct": ...,
        }
        
        # Hiring recommendation (T3 call)
        recommendation = await self.generate_recommendation(
            transcript, evaluations, voice_analytics
        )
        
        return PostMortemReport(
            session_id=session_id,
            scores=evaluations,
            voice_analytics=voice_analytics,
            trend=trend,
            hiring_recommendation=recommendation,
            top_improvement_areas=self.find_weakest_dimensions(evaluations, history),
        )
    
    async def generate_recommendation(self, transcript, scores, voice):
        prompt = render("prompts/hiring_recommendation_v1.md", {
            "transcript": transcript,
            "scores": scores,
            "voice_analytics": voice,
        })
        return await self.t3_model.generate(prompt)  # ~$0.04 per call

Frontend: src/renderer/components/PostMortemReport.tsx
  Uses: <Card>, <Table>, <Badge>, <Progress>, <Accordion>, <TrendChart>
  
  <Tabs defaultValue="scores">
    <TabsList>
      <TabsTrigger value="scores">Scores</TabsTrigger>
      <TabsTrigger value="voice">Voice Analytics</TabsTrigger>
      <TabsTrigger value="trends">Trends</TabsTrigger>
      <TabsTrigger value="recommendation">Verdict</TabsTrigger>
    </TabsList>
    ...
  </Tabs>
```

---

## Epic 9: Compatibility & Migration (Cross-cutting)

> **Goal:** v1 data is fully preserved and readable; v2 schemas are future-proof.

### US-013: As an existing user, I want all my v1 text sessions preserved and viewable in v2
**Priority:** P0 | **Estimate:** 1.5d

#### Implementation tickets

**COMPAT-001: Alembic migration v1→v2** (1d)
```
Backend: alembic/versions/002_voice_tables.py

Operations:
  # New tables (all additive — no v1 tables modified structurally)
  op.create_table("voice_sessions", ...)
  op.create_table("voice_transcripts", ...)
  op.create_table("transcript_corrections", ...)
  op.create_table("interviewer_personas", ...)
  op.create_table("session_presets", ...)
  
  # Amendments to existing tables (backward-compatible)
  op.add_column("model_calls", 
      Column("transport", String, server_default="gateway"))
  op.add_column("model_calls",
      Column("audio_duration_seconds", Float, nullable=True))
  
  # Seed default data
  op.execute(insert_default_personas)
  op.execute(insert_default_presets)

Downgrade (backward compat):
  op.drop_table("session_presets")
  op.drop_table("interviewer_personas")
  ... (reverse order)
  op.drop_column("model_calls", "audio_duration_seconds")
  op.drop_column("model_calls", "transport")

Tests:
  test_migration_up_from_v1()
  test_migration_down_to_v1()
  test_v1_sessions_readable_after_migration()
  test_v1_evaluations_unchanged_after_migration()
```

**COMPAT-002: API version routing** (0.5d)
```
Backend: main.py

# v1 endpoints unchanged — backward compatible
app.include_router(v1_router, prefix="/api/v1")

# v2 endpoints — new voice features
app.include_router(v2_router, prefix="/api/v2")

# v1 endpoints MUST remain functional:
#   GET  /api/v1/sessions
#   POST /api/v1/sessions
#   POST /api/v1/sessions/{id}/answer
#   GET  /api/v1/sessions/{id}/evaluation
#   GET  /api/v1/analytics/*

# v2 adds (does not replace):
#   POST /api/v2/voice/session/create
#   POST /api/v2/voice/transcript/segment
#   GET  /api/v2/presets
#   POST /api/v2/presets
#   GET  /api/v2/sessions/{id}/timeline
#   GET  /api/v2/sessions/{id}/postmortem

# Breaking change detection in CI:
#   openapi-diff v1_spec.json current_spec.json --fail-on-incompatible
```

**COMPAT-003: Schema versioning for presets & recordings** (0.5d)
```
All JSON schemas include a version field:

{
  "version": 1,
  "name": "Big Tech System Design",
  ...
}

Loaders use version-aware deserialization:

def load_preset(data: dict) -> Preset:
    version = data.get("version", 1)
    if version == 1:
        return PresetV1.parse(data)
    elif version == 2:
        return PresetV2.parse(data)
    else:
        # Forward compat: try latest schema, warn on unknown fields
        logger.warning(f"Unknown preset version {version}, trying latest")
        return PresetV2.parse(data, strict=False)

Unknown fields are silently preserved (open-world JSON):
  When saving a preset loaded from a newer version,
  unknown fields are round-tripped unchanged.
  
  Implemented via Pydantic model_config = ConfigDict(extra="allow")
```

---

## Release Checklist

### P0 Release Gate
- [ ] All VOICE-* tickets complete and tested
- [ ] All STATE-* tickets complete and tested
- [ ] TURN-001, TURN-002 complete (PTT only)
- [ ] All TRANS-* tickets complete and tested
- [ ] COMPAT-001 through COMPAT-003 complete
- [ ] NFR-01, NFR-04, NFR-05, NFR-12, NFR-13 validated
- [ ] 5 complete voice interview sessions without crashes
- [ ] Cost tracking accurate within 10% of actual OpenAI billing
- [ ] v1 sessions still fully functional after migration

### P1 Release Gate
- [ ] All TURN-003 through TURN-005 complete (VAD + barge-in)
- [ ] All HUMAN-* tickets complete
- [ ] All PERSONA-* tickets complete
- [ ] NFR-07 validated (WER <8% for technical vocab)
- [ ] 3 sessions with each of the 4 default presets — naturalness score ≥3.5/5
- [ ] No "as an AI" or banned phrases in 20 test sessions

### P2 Release Gate
- [ ] All COACH-* tickets complete
- [ ] All RECORD-* tickets complete
- [ ] NFR-09 validated (filler detection >95%)
- [ ] NFR-10 validated (AES-256 encryption)
- [ ] Playback sync accuracy: transcript highlights within ±500ms of audio
- [ ] Post-mortem report generates in <30s
- [ ] Storage cleanup works correctly at 5GB threshold
