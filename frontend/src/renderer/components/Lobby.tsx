import { useEffect, useState } from "react";
import { Card } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { MicCheck } from "@/renderer/components/MicCheck";
import { CostIndicator } from "@/renderer/components/CostIndicator";
import { api, type Persona, type Preset } from "@/renderer/lib/api";

interface LobbyProps {
  onStart: (preset: Preset, persona: Persona, sessionMode: string, turnTakingMode: string) => void;
}

export function Lobby({ onStart }: LobbyProps) {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [sessionMode, setSessionMode] = useState("exam");
  const [turnTakingMode, setTurnTakingMode] = useState("ptt");
  const [micChecked, setMicChecked] = useState(false);

  useEffect(() => {
    void api.getPresets().then(setPresets);
    void api.getPersonas().then(setPersonas);
  }, []);

  const selectedPreset = presets.find((p) => p.id === selectedPresetId);
  const selectedPersona = personas.find((p) => p.id === selectedPreset?.persona_id);

  return (
    <div className="min-h-screen bg-slate-50 p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">AI Interview Coach</h1>

      <Card className="p-4 mb-4">
        <h2 className="font-semibold text-sm mb-3">Choose Interview Preset</h2>
        <div className="space-y-2">
          {presets.map((p) => {
            const persona = personas.find((per) => per.id === p.persona_id);
            return (
              <button
                key={p.id}
                onClick={() => setSelectedPresetId(p.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedPresetId === p.id
                    ? "border-slate-900 bg-slate-100"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-sm">{p.name}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {persona?.name ?? "—"} • {persona?.personality ?? "—"} • {p.duration_minutes}min • {p.question_count} questions
                    </p>
                  </div>
                  <Badge variant="secondary">{p.session_mode}</Badge>
                </div>
              </button>
            );
          })}
          {presets.length === 0 && (
            <p className="text-sm text-slate-400 italic">Loading presets...</p>
          )}
        </div>
      </Card>

      <Card className="p-4 mb-4">
        <h2 className="font-semibold text-sm mb-3">Session Settings</h2>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-500 block mb-1">Session Mode</label>
            <div className="flex gap-2">
              <button
                onClick={() => setSessionMode("exam")}
                className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                  sessionMode === "exam"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-transparent text-slate-600 border-slate-300"
                }`}
              >
                Exam ($0.30/min)
              </button>
              <button
                disabled
                title="Coming in P1"
                className="px-3 py-1 rounded-md text-xs font-medium border opacity-40 cursor-not-allowed bg-transparent text-slate-600 border-slate-300"
              >
                Practice (Free) — Coming soon
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500 block mb-1">Turn-taking</label>
            <div className="flex gap-2">
              {["ptt"].map((m) => (
                <button
                  key={m}
                  onClick={() => setTurnTakingMode(m)}
                  className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                    turnTakingMode === m
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-transparent text-slate-600 border-slate-300"
                  }`}
                >
                  Push-to-Talk
                </button>
              ))}
              <span className="px-3 py-1 rounded-md text-xs font-medium border opacity-40 bg-transparent text-slate-600 border-slate-300">
                Auto-detect (P1)
              </span>
            </div>
          </div>

          {selectedPreset && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">Estimated cost</span>
              <CostIndicator
                costUsd={selectedPreset.duration_minutes * 0.3}
                sessionMode={sessionMode}
              />
            </div>
          )}
        </div>
      </Card>

      {!micChecked && (
        <Card className="p-4 mb-4">
          <MicCheck onConfirm={() => setMicChecked(true)} />
        </Card>
      )}

      <Button
        size="lg"
        className="w-full"
        disabled={!selectedPreset || !micChecked}
        onClick={() => {
          if (selectedPreset && selectedPersona) {
            onStart(selectedPreset, selectedPersona, sessionMode, turnTakingMode);
          }
        }}
      >
        Start Interview
      </Button>
    </div>
  );
}