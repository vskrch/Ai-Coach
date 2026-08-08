import { useEffect, useRef, useState } from "react";
import { Card } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { TurnKeyBar } from "@/renderer/components/TurnKeyBar";
import { TranscriptPanel } from "@/renderer/components/TranscriptPanel";
import { StateBreadcrumb } from "@/renderer/components/StateBreadcrumb";
import { ConnectionStatus } from "@/renderer/components/ConnectionStatus";
import { CostIndicator } from "@/renderer/components/CostIndicator";
import { WebRTCManager } from "@/renderer/voice/WebRTCManager";
import { TurnManager } from "@/renderer/voice/TurnManager";
import { SSEManager } from "@/renderer/voice/SSEManager";
import { TranscriptManager, type TranscriptSegment } from "@/renderer/voice/TranscriptManager";
import { api, type Preset, type Persona } from "@/renderer/lib/api";

interface LiveInterviewProps {
  preset: Preset;
  persona: Persona;
  sessionMode: string;
  turnTakingMode: string;
  onExit: () => void;
}

export function LiveInterview({
  preset,
  persona,
  sessionMode,
  turnTakingMode,
  onExit,
}: LiveInterviewProps) {
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [currentState, setCurrentState] = useState("lobby");
  const [questionIndex, setQuestionIndex] = useState(1);
  const [isHolding, setIsHolding] = useState(false);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState | null>(null);
  const [costUsd, setCostUsd] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const webrtcRef = useRef<WebRTCManager | null>(null);
  const turnManagerRef = useRef<TurnManager | null>(null);
  const sseManagerRef = useRef<SSEManager | null>(null);
  const transcriptManagerRef = useRef<TranscriptManager | null>(null);
  const sessionIdRef = useRef<string>("");
  // Real measured audio duration per turn (replaces the fabricated 5s constant):
  // candidate speaking time + interviewer response wall-time per response.done.
  const holdStartRef = useRef<number>(0);
  const candidateAudioMsRef = useRef(0);
  const responseStartRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      try {
        const session = await api.createSession(
          persona.id,
          preset.id,
          sessionMode,
          turnTakingMode
        );
        if (cancelled) return;

        sessionIdRef.current = session.session_id;

        const webrtc = new WebRTCManager();
        webrtcRef.current = webrtc;

        webrtc.onConnectionStateChange = (state) => {
          setConnectionState(state);
          if (state === "failed" || state === "disconnected") {
            void api.reportError(session.session_id, "connection_drop");
          }
        };

        const transcriptManager = new TranscriptManager(setTranscript, (speaker, text, startMs, endMs) =>
          api.saveTranscriptSegment(session.session_id, speaker, text, startMs, endMs)
        );
        transcriptManagerRef.current = transcriptManager;

        webrtc.onEvent = (event) => {
          transcriptManager.handleRealtimeEvent(event);

          if (
            event.type === "response.audio_transcript.delta" ||
            event.type === "response.started"
          ) {
            if (!responseStartRef.current) responseStartRef.current = Date.now();
          }
          if (event.type === "input_audio_buffer.speech_started") {
            holdStartRef.current = Date.now();
          }
          if (event.type === "input_audio_buffer.speech_stopped" && holdStartRef.current) {
            candidateAudioMsRef.current += Date.now() - holdStartRef.current;
            holdStartRef.current = 0;
          }

          if (event.type === "response.done") {
            const interviewerMs = responseStartRef.current
              ? Date.now() - responseStartRef.current
              : 0;
            responseStartRef.current = 0;
            const audioDurationSec = (candidateAudioMsRef.current + interviewerMs) / 1000;
            candidateAudioMsRef.current = 0;

            const usage = (event as { response?: { usage?: { input_tokens?: number; output_tokens?: number } } }).response?.usage;
            void api
              .recordCost(session.session_id, {
                tokens_in: usage?.input_tokens ?? 0,
                tokens_out: usage?.output_tokens ?? 0,
                audio_duration_seconds: Math.round(audioDurationSec * 100) / 100,
              })
              .catch(() => {});
            void api
              .getCost(session.session_id)
              .then((c) => setCostUsd(c.cost_usd))
              .catch(() => {});
          }
        };

        await webrtc.connect(session.ephemeral_key, session.ice_servers);
        if (cancelled) return;

        const turnManager = new TurnManager(
          async (event, context) => {
            if (event === "candidate_speech_started") {
              holdStartRef.current = Date.now();
            }
            if (event === "turn_end" && holdStartRef.current) {
              candidateAudioMsRef.current += Date.now() - holdStartRef.current;
              holdStartRef.current = 0;
            }
            const result = await api.transitionState(session.session_id, event, context);
            setCurrentState(result.to_state);
          },
          (muted) => webrtc.muteLocalAudio(muted),
          (msg) => webrtc.sendDataChannelMessage(msg)
        );
        turnManager.setMode(turnTakingMode as "ptt" | "vad" | "manual");
        turnManagerRef.current = turnManager;

        document.addEventListener("keydown", turnManager.onKeyDown);
        document.addEventListener("keyup", turnManager.onKeyUp);

        const sseManager = new SSEManager(
          import.meta.env.VITE_BACKEND_URL ?? "http://localhost:8000",
          session.session_id,
          (event) => {
            if (event.type === "state_change") {
              setCurrentState(event.to_state as string);
              if (event.context && typeof event.context === "object") {
                const ctx = event.context as { question_index?: number };
                if (ctx.question_index) setQuestionIndex(ctx.question_index);
              }
            }
            if (event.type === "state_resync") {
              setCurrentState(event.current_state as string);
            }
          },
          () => setError("Connection lost. Please restart the session.")
        );
        sseManager.connect();
        sseManagerRef.current = sseManager;

        // Start the interview
        const result = await api.transitionState(session.session_id, "session_start", {});
        setCurrentState(result.to_state);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to start session");
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      const tm = turnManagerRef.current;
      if (tm) {
        document.removeEventListener("keydown", tm.onKeyDown);
        document.removeEventListener("keyup", tm.onKeyUp);
      }
      sseManagerRef.current?.disconnect();
      webrtcRef.current?.disconnect();
    };
  }, [persona.id, preset.id, sessionMode, turnTakingMode]);

  const handleHoldStart = () => {
    setIsHolding(true);
    void turnManagerRef.current?.startSpeaking();
  };

  const handleHoldEnd = () => {
    setIsHolding(false);
    void turnManagerRef.current?.endSpeaking();
  };

  const handleEndSession = async () => {
    const sid = sessionIdRef.current;
    if (sid) {
      // end_session is valid from every non-terminal state (state machine maps it
      // to WRAP_UP / DEBRIEF / SESSION_ENDED depending on where we are).
      await api.transitionState(sid, "end_session", {}).catch(() => {});
    }
    webrtcRef.current?.disconnect();
    sseManagerRef.current?.disconnect();
    onExit();
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4">
      {error && (
        <div className="mb-4 p-3 bg-red-100 border border-red-300 rounded-lg text-red-700 text-sm">
          {error}
          <Button variant="outline" size="sm" className="ml-4" onClick={onExit}>
            Back to Lobby
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-[calc(100vh-2rem)]">
        <div className="flex flex-col gap-4">
          <Card className="flex-1 flex flex-col items-center justify-center p-8">
            <div
              className={`w-24 h-24 rounded-full transition-colors ${
                isHolding ? "bg-red-500 animate-pulse" : "bg-slate-300"
              }`}
            />
            <p className="mt-4 text-sm text-slate-500">
              {isHolding ? "Listening..." : "Hold to speak"}
            </p>

            <div className="mt-6 w-full">
              <StateBreadcrumb
                currentState={currentState}
                questionIndex={questionIndex}
                totalQuestions={preset.question_count}
              />
            </div>

            <div className="mt-4 flex items-center gap-4">
              <ConnectionStatus state={connectionState} />
              <CostIndicator costUsd={costUsd} sessionMode={sessionMode} />
            </div>

            <div className="mt-6">
              <TurnKeyBar
                mode={turnTakingMode as "ptt" | "vad" | "manual"}
                isHolding={isHolding}
                onModeChange={() => {}}
                onHoldStart={handleHoldStart}
                onHoldEnd={handleHoldEnd}
                onDoneTap={() => void turnManagerRef.current?.onDoneTap()}
                onEndSession={handleEndSession}
              />
            </div>
          </Card>
        </div>

        <TranscriptPanel
          segments={transcript}
          scrollLocked={scrollLocked}
          onScrollLockChange={setScrollLocked}
        />
      </div>
    </div>
  );
}