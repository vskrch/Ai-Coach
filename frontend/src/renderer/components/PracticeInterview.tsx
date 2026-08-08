import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Card, CardContent } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Avatar, AvatarFallback } from "@/renderer/components/ui/avatar";
import { TranscriptPanel } from "@/renderer/components/TranscriptPanel";
import { CostIndicator } from "@/renderer/components/CostIndicator";
import { BrowserVoiceManager, isBrowserVoiceSupported } from "@/renderer/voice/BrowserVoiceManager";
import { questionsFor } from "@/renderer/voice/questionBank";
import type { TranscriptSegment } from "@/renderer/voice/TranscriptManager";
import { api, type Persona, type Preset } from "@/renderer/lib/api";
import { toast } from "sonner";

interface PracticeInterviewProps {
  preset: Preset;
  persona: Persona;
  sessionMode: string;
  turnTakingMode: string;
  onExit: () => void;
  onDebrief: (sessionId: string) => void;
}

type Phase = "intro" | "question" | "listening" | "wrapup";

const GREETINGS = [
  "Welcome. I'm your interviewer for this practice session. Let's begin.",
  "Hello, and thanks for joining. We'll work through a few questions today.",
  "Hi there. Let's get started — answer as if this were the real thing.",
];

export function PracticeInterview({
  preset,
  persona,
  onExit,
  onDebrief,
}: PracticeInterviewProps) {
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [phase, setPhase] = useState<Phase>("intro");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);

  // Refs beat state for the voice callbacks (they close over stale values otherwise).
  const voiceRef = useRef<BrowserVoiceManager | null>(null);
  const questionsRef = useRef<string[]>([]);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const sessionIdRef = useRef("");
  const questionIndexRef = useRef(0);
  const seqRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    questionsRef.current = questionsFor(preset.question_types, preset.question_count);
  }, [preset.question_count, preset.question_types]);

  const pushSegment = useCallback((speaker: "interviewer" | "candidate", text: string, final: boolean) => {
    if (!text.trim()) return;
    const seg: TranscriptSegment = {
      id: final ? `seg-${seqRef.current++}` : "live",
      speaker,
      text,
      startMs: Date.now(),
      endMs: Date.now(),
      isFinal: final,
    };
    if (final) segmentsRef.current = [...segmentsRef.current, seg];
    setTranscript(final ? [...segmentsRef.current] : [...segmentsRef.current, seg]);
    if (final && sessionIdRef.current) {
      void api
        .saveTranscriptSegment(sessionIdRef.current, speaker, text, 0, 0)
        .catch(() => {});
    }
  }, []);

  const speak = useCallback(
    async (text: string) => {
      pushSegment("interviewer", text, true);
      await voiceRef.current?.speak(text);
    },
    [pushSegment]
  );

  const askQuestion = useCallback(
    async (index: number) => {
      const q = questionsRef.current[index];
      if (!q) return;
      setQuestionIndex(index);
      questionIndexRef.current = index;
      setCurrentQuestion(q);
      setPhase("question");
      await speak(`${q}`);
      setPhase("listening");
      voiceRef.current?.startListening();
    },
    [speak]
  );

  const advanceAfterAnswer = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    const sid = sessionIdRef.current;
    const nextIdx = questionIndexRef.current + 1;
    // question_asked -> candidate_answering -> transition per state machine
    await api.transitionState(sid, "candidate_speech_started", {}).catch(() => {});
    await api.transitionState(sid, "turn_end", {}).catch(() => {});
    if (nextIdx < questionsRef.current.length) {
      await api.transitionState(sid, "next_question", {}).catch(() => {});
      await askQuestion(nextIdx);
    } else {
      await api.transitionState(sid, "last_question_done", {}).catch(() => {});
      setPhase("wrapup");
      await speak(
        "That's all the questions. Thank you — great work today. I'll wrap up and take you to your debrief."
      );
      await api.transitionState(sid, "wrap_up_complete", {}).catch(() => {});
      await api.transitionState(sid, "debrief_complete", {}).catch(() => {});
      onDebrief(sid);
    }
    busyRef.current = false;
  }, [askQuestion, onDebrief, speak]);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (!isBrowserVoiceSupported()) {
        setError("Your browser doesn't support the Web Speech API. Use Chrome, Edge, or Safari.");
        return;
      }
      try {
        const session = await api.createSession(persona.id, preset.id, "practice", "manual");
        if (cancelled) return;
        sessionIdRef.current = session.session_id;
        await api.transitionState(session.session_id, "session_start", {}).catch(() => {});

        const voice = new BrowserVoiceManager((final, text) => {
          if (final) {
            pushSegment("candidate", text, true);
            void advanceAfterAnswer();
          } else {
            setInterim(text);
          }
        });
        voiceRef.current = voice;

        const greeting =
          GREETINGS[Math.floor(Math.random() * GREETINGS.length)] +
          ` I'll ask you ${questionsRef.current.length} questions. Speak freely — I'll take a turn after each answer.`;
        await speak(greeting);
        await api.transitionState(session.session_id, "intro_complete", {}).catch(() => {});
        await askQuestion(0);
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "Failed to start practice session";
          setError(msg);
          toast.error("Failed to start practice session", { description: msg });
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      voiceRef.current?.dispose();
    };
  }, [advanceAfterAnswer, askQuestion, persona.id, preset.id, pushSegment, speak]);

  const totalQuestions = questionsRef.current.length || preset.question_count;

  return (
    <div className="min-h-screen bg-background p-4">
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

      {!error && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-[calc(100vh-2rem)]">
          <div className="flex flex-col gap-4">
            <Card className="flex-1 flex flex-col items-center justify-center">
              <CardContent className="pt-6 flex flex-col items-center w-full">
                <Avatar className="w-24 h-24 text-2xl">
                  <AvatarFallback>{persona.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <p className="mt-3 text-sm font-medium">{persona.name}</p>
                <p className="text-xs text-muted-foreground">{persona.personality} — Free browser voice</p>

                <div className="mt-6 w-full max-w-md text-center space-y-3">
                  <Badge variant="outline" className="text-xs">
                    Question {Math.min(questionIndex + 1, totalQuestions)} of {totalQuestions}
                  </Badge>
                  {currentQuestion && <p className="text-sm leading-relaxed">{currentQuestion}</p>}
                  {interim && phase === "listening" && (
                    <p className="text-sm text-muted-foreground italic">
                      <Mic className="w-3.5 h-3.5 inline mr-1" />
                      {interim}
                    </p>
                  )}
                  <Badge
                    variant={phase === "listening" ? "default" : "secondary"}
                    className={phase === "listening" ? "animate-pulse" : ""}
                  >
                    {(phase === "intro" || phase === "question") && "Interviewer speaking…"}
                    {phase === "listening" && "Listening — you can speak"}
                    {phase === "wrapup" && "Wrapping up…"}
                  </Badge>
                </div>

                <div className="mt-6 flex items-center gap-4">
                  <CostIndicator costUsd={0} sessionMode="practice" />
                  {phase === "listening" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        voiceRef.current?.stopListening();
                        setPhase("question");
                        void advanceAfterAnswer();
                      }}
                    >
                      <Square className="w-4 h-4 mr-2" />
                      Skip
                    </Button>
                  )}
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
    </div>
  );
}
