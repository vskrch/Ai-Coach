import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard } from "lucide-react";
import { Card, CardContent } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { TurnKeyBar } from "@/renderer/components/TurnKeyBar";
import { TranscriptPanel } from "@/renderer/components/TranscriptPanel";
import { StateBreadcrumb } from "@/renderer/components/StateBreadcrumb";
import { ConnectionStatus } from "@/renderer/components/ConnectionStatus";
import { CostIndicator } from "@/renderer/components/CostIndicator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/renderer/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@/renderer/components/ui/table";
import { WebRTCManager } from "@/renderer/voice/WebRTCManager";
import { TurnManager, type TurnMode } from "@/renderer/voice/TurnManager";
import { SSEManager } from "@/renderer/voice/SSEManager";
import { TranscriptManager, type TranscriptSegment } from "@/renderer/voice/TranscriptManager";
import { api, type Preset, type Persona } from "@/renderer/lib/api";
import { toast } from "sonner";

interface LiveInterviewProps {
  preset: Preset;
  persona: Persona;
  sessionMode: string;
  turnTakingMode: string;
  onExit: () => void;
  onDebrief: (sessionId: string) => void;
}

export function LiveInterview({
  preset,
  persona,
  sessionMode,
  turnTakingMode,
  onExit,
  onDebrief,
}: LiveInterviewProps) {
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [currentState, setCurrentState] = useState("lobby");
  const [questionIndex, setQuestionIndex] = useState(1);
  const [isHolding, setIsHolding] = useState(false);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState | null>(null);
  const [costUsd, setCostUsd] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [showTimeoutDialog, setShowTimeoutDialog] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [turnMode, setTurnMode] = useState<TurnMode>(turnTakingMode as TurnMode);

  const webrtcRef = useRef<WebRTCManager | null>(null);
  const turnManagerRef = useRef<TurnManager | null>(null);
  const sseManagerRef = useRef<SSEManager | null>(null);
  const transcriptManagerRef = useRef<TranscriptManager | null>(null);
  const sessionIdRef = useRef<string>("");
  const holdStartRef = useRef<number>(0);
  const candidateAudioMsRef = useRef(0);
  const responseStartRef = useRef<number>(0);
  const sessionStartRef = useRef<number>(0);

  const handleEndSession = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (sid) {
      await api.transitionState(sid, "end_session", {}).catch(() => {});
    }
    webrtcRef.current?.disconnect();
    sseManagerRef.current?.disconnect();
    if (sid) {
      onDebrief(sid);
    } else {
      onExit();
    }
  }, [onDebrief, onExit]);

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
        sessionStartRef.current = Date.now();

        const webrtc = new WebRTCManager();
        webrtcRef.current = webrtc;

        webrtc.onConnectionStateChange = (state) => {
          setConnectionState(state);
          if (state === "failed") {
            toast.error("Connection failed");
            void api.reportError(session.session_id, "connection_drop")
              .then((res) => {
                if (res.recovered && res.token) {
                  toast.success("Reconnecting...");
                  void webrtc.reconnect(res.token, session.ice_servers, session.sdp_endpoint)
                    .then(() => toast.success("Reconnected"))
                    .catch(() => toast.error("Reconnect failed — please restart"));
                } else if (res.fallback === "text_mode") {
                  toast.warning("Connection lost. Text fallback not available in P0.");
                } else {
                  toast.error("Connection lost permanently");
                }
              })
              .catch(() => toast.error("Error recovery failed"));
          }
          if (state === "disconnected") {
            toast.warning("Connection dropped. Attempting reconnect...");
          }
          if (state === "connected") {
            toast.success("Connected to interview");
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
            event.type === "response.output_audio_transcript.delta" ||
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
              .then(() => api.getCost(session.session_id))
              .then((c) => setCostUsd(c.cost_usd))
              .catch(() => {});
          }
        };

        await webrtc.connect(session.ephemeral_key, session.ice_servers, session.sdp_endpoint);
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
            try {
              const result = await api.transitionState(session.session_id, event, context);
              setCurrentState(result.to_state);
            } catch (e) {
              toast.error("State transition failed", { description: e instanceof Error ? e.message : undefined });
            }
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
          () => {
            setError("Connection lost. Please restart the session.");
            toast.error("Connection lost permanently");
          }
        );
        sseManager.connect();
        sseManagerRef.current = sseManager;

        const result = await api.transitionState(session.session_id, "session_start", {});
        setCurrentState(result.to_state);
        setConnecting(false);
        toast.success("Interview started");
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "Failed to start session";
          setError(msg);
          setConnecting(false);
          toast.error("Failed to start session", { description: msg });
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

  // Session timeout warning (preset.duration_minutes - 5 min)
  useEffect(() => {
    const warningMs = Math.max((preset.duration_minutes - 5) * 60 * 1000, 60000);
    const timeoutMs = preset.duration_minutes * 60 * 1000;
    const warningTimer = setTimeout(() => {
      toast.warning("5 minutes remaining", { description: "Your session will end soon." });
    }, warningMs);
    const timeoutTimer = setTimeout(() => {
      setShowTimeoutDialog(true);
    }, timeoutMs);
    return () => {
      clearTimeout(warningTimer);
      clearTimeout(timeoutTimer);
    };
  }, [preset.duration_minutes]);

  // Keyboard shortcuts: ? to toggle help
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShowShortcuts((s) => !s);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const handleHoldStart = () => {
    setIsHolding(true);
    void turnManagerRef.current?.startSpeaking();
  };

  const handleHoldEnd = () => {
    setIsHolding(false);
    void turnManagerRef.current?.endSpeaking();
  };

  // Switch turn-taking live via session.update over the data channel.
  const handleModeChange = (mode: TurnMode) => {
    turnManagerRef.current?.setMode(mode);
    setTurnMode(mode);
    // vad/manual keep the mic open; ptt mutes until the key is held.
    webrtcRef.current?.muteLocalAudio(mode === "ptt");
    const turnDetection =
      mode === "vad"
        ? {
            type: "server_vad",
            create_response: true,
            interrupt_response: true,
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 1500,
          }
        : null;
    webrtcRef.current?.sendDataChannelMessage({
      type: "session.update",
      session: { audio: { input: { turn_detection: turnDetection } } },
    });
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="flex justify-end mb-2">
        <Button variant="ghost" size="sm" onClick={() => setShowShortcuts(true)}>
          <Keyboard className="w-4 h-4 mr-2" />
          Shortcuts
        </Button>
      </div>

      {error && (
        <Card className="mb-4 border-destructive">
          <CardContent className="pt-6 flex items-center justify-between">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={onExit}>
              Back to Lobby
            </Button>
          </CardContent>
        </Card>
      )}

      {connecting && (
        <div className="min-h-screen bg-background p-4 max-w-3xl mx-auto space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {!connecting && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-[calc(100vh-2rem)]">
          <div className="flex flex-col gap-4">
            <Card className="flex-1 flex flex-col items-center justify-center">
              <CardContent className="pt-6 flex flex-col items-center">
                <div
                  className={`w-24 h-24 rounded-full transition-colors ${
                    isHolding ? "bg-destructive animate-pulse" : "bg-muted"
                  }`}
                />
                <p className="mt-4 text-sm text-muted-foreground">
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
                    mode={turnMode}
                    isHolding={isHolding}
                    onModeChange={handleModeChange}
                    onHoldStart={handleHoldStart}
                    onHoldEnd={handleHoldEnd}
                    onDoneTap={() => void turnManagerRef.current?.onDoneTap()}
                    onEndSession={handleEndSession}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <TranscriptPanel
            segments={transcript}
            scrollLocked={scrollLocked}
            onScrollLockChange={setScrollLocked}
          />
        </div>
      )}

      <Dialog open={showTimeoutDialog} onOpenChange={setShowTimeoutDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Session time is up</DialogTitle>
            <DialogDescription>
              Your {preset.duration_minutes}-minute interview has ended. Wrapping up the session.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={handleEndSession}>Go to Debrief</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard Shortcuts</DialogTitle>
            <DialogDescription>
              Use these shortcuts during your interview.
            </DialogDescription>
          </DialogHeader>
          <Table>
            <TableBody>
              <TableRow>
                <TableCell className="font-mono">Space (hold)</TableCell>
                <TableCell>Push-to-talk — speak while held</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-mono">?</TableCell>
                <TableCell>Toggle this shortcuts dialog</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <DialogFooter>
            <Button onClick={() => setShowShortcuts(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}