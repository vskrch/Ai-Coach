import { useState } from "react";
import { createRoot } from "react-dom/client";
import { TooltipProvider } from "@/renderer/components/ui/tooltip";
import { Toaster } from "@/renderer/components/ui/sonner";
import { ErrorBoundary } from "@/renderer/components/ErrorBoundary";
import { Lobby } from "@/renderer/components/Lobby";
import { LiveInterview } from "@/renderer/components/LiveInterview";
import { PracticeInterview } from "@/renderer/components/PracticeInterview";
import { Debrief } from "@/renderer/components/Debrief";
import type { Persona, Preset } from "@/renderer/lib/api";
import "@/renderer/styles.css";

type Phase =
  | { kind: "lobby" }
  | { kind: "live"; preset: Preset; persona: Persona; sessionMode: string; turnTakingMode: string }
  | { kind: "debrief"; sessionId: string; preset: Preset; persona: Persona };

function App() {
  const [phase, setPhase] = useState<Phase>({ kind: "lobby" });

  return (
    <ErrorBoundary>
      <TooltipProvider delayDuration={200}>
        {phase.kind === "lobby" && (
          <Lobby
            onStart={(preset, persona, sessionMode, turnTakingMode) =>
              setPhase({ kind: "live", preset, persona, sessionMode, turnTakingMode })
            }
          />
        )}

        {phase.kind === "live" &&
          (phase.sessionMode === "practice" ? (
            <PracticeInterview
              preset={phase.preset}
              persona={phase.persona}
              sessionMode={phase.sessionMode}
              turnTakingMode={phase.turnTakingMode}
              onExit={() => setPhase({ kind: "lobby" })}
              onDebrief={(sessionId) =>
                setPhase({ kind: "debrief", sessionId, preset: phase.preset, persona: phase.persona })
              }
            />
          ) : (
            <LiveInterview
              preset={phase.preset}
              persona={phase.persona}
              sessionMode={phase.sessionMode}
              turnTakingMode={phase.turnTakingMode}
              onExit={() => setPhase({ kind: "lobby" })}
              onDebrief={(sessionId) =>
                setPhase({ kind: "debrief", sessionId, preset: phase.preset, persona: phase.persona })
              }
            />
          ))}

        {phase.kind === "debrief" && (
          <Debrief
            sessionId={phase.sessionId}
            preset={phase.preset}
            persona={phase.persona}
            onRestart={() => setPhase({ kind: "lobby" })}
          />
        )}

        <Toaster />
      </TooltipProvider>
    </ErrorBoundary>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);