import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Lobby } from "@/renderer/components/Lobby";
import { LiveInterview } from "@/renderer/components/LiveInterview";
import type { Persona, Preset } from "@/renderer/lib/api";
import "@/renderer/styles.css";

function App() {
  const [session, setSession] = useState<{
    preset: Preset;
    persona: Persona;
    sessionMode: string;
    turnTakingMode: string;
  } | null>(null);

  if (session) {
    return (
      <LiveInterview
        preset={session.preset}
        persona={session.persona}
        sessionMode={session.sessionMode}
        turnTakingMode={session.turnTakingMode}
        onExit={() => setSession(null)}
      />
    );
  }

  return (
    <Lobby
      onStart={(preset, persona, sessionMode, turnTakingMode) =>
        setSession({ preset, persona, sessionMode, turnTakingMode })
      }
    />
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);