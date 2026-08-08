import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/renderer/components/ui/toggle-group";
import { Separator } from "@/renderer/components/ui/separator";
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
  const [apiKey, setApiKeyState] = useState<string>(
    () => localStorage.getItem("ai_coach_api_key") ?? ""
  );
  const hasApiKey = apiKey.trim().length > 0;

  useEffect(() => {
    if (!hasApiKey) return;
    void api.getPresets().then(setPresets).catch(() => {});
    void api.getPersonas().then(setPersonas).catch(() => {});
  }, [hasApiKey]);

  const selectedPreset = presets.find((p) => p.id === selectedPresetId);
  const selectedPersona = personas.find((p) => p.id === selectedPreset?.persona_id);

  return (
    <div className="min-h-screen bg-background p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">AI Interview Coach</h1>

      {!hasApiKey ? (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-sm">Backend API Key</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Required once to reach the local backend. It is the <code>API_KEY</code> from
              your backend .env. Stored only on this device.
            </p>
            <div className="flex gap-2">
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKeyState(e.target.value)}
                placeholder="Paste backend API key"
              />
              <Button
                onClick={() => {
                  localStorage.setItem("ai_coach_api_key", apiKey.trim());
                  setApiKeyState(apiKey.trim());
                }}
                disabled={!apiKey.trim()}
              >
                Save
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex items-center justify-between mb-4">
          <Badge variant="secondary">Backend API key set</Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              localStorage.removeItem("ai_coach_api_key");
              setApiKeyState("");
              setPresets([]);
              setPersonas([]);
            }}
          >
            Change key
          </Button>
        </div>
      )}

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-sm">Choose Interview Preset</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {presets.map((p) => {
            const persona = personas.find((per) => per.id === p.persona_id);
            return (
              <button
                key={p.id}
                onClick={() => setSelectedPresetId(p.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedPresetId === p.id
                    ? "border-primary bg-accent"
                    : "border-border hover:border-muted-foreground"
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-sm">{p.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {persona?.name ?? "—"} • {persona?.personality ?? "—"} • {p.duration_minutes}min • {p.question_count} questions
                    </p>
                  </div>
                  <Badge variant="secondary">{p.session_mode}</Badge>
                </div>
              </button>
            );
          })}
          {presets.length === 0 && (
            <p className="text-sm text-muted-foreground italic">Loading presets...</p>
          )}
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-sm">Session Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs">Session Mode</Label>
            <ToggleGroup
              type="single"
              value={sessionMode}
              onValueChange={(v) => v && setSessionMode(v)}
              variant="outline"
              size="sm"
            >
              <ToggleGroupItem value="exam">Exam ($0.30/min)</ToggleGroupItem>
              <ToggleGroupItem value="practice" disabled>
                Practice (Free) — Coming soon
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Turn-taking</Label>
            <ToggleGroup
              type="single"
              value={turnTakingMode}
              onValueChange={(v) => v && setTurnTakingMode(v)}
              variant="outline"
              size="sm"
            >
              <ToggleGroupItem value="ptt">Push-to-Talk</ToggleGroupItem>
              <ToggleGroupItem value="vad" disabled>
                Auto-detect (P1)
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {selectedPreset && (
            <>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Estimated cost</span>
                <CostIndicator
                  costUsd={selectedPreset.duration_minutes * 0.3}
                  sessionMode={sessionMode}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {!micChecked && (
        <Card className="mb-4">
          <CardContent className="pt-6">
            <MicCheck onConfirm={() => setMicChecked(true)} />
          </CardContent>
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
