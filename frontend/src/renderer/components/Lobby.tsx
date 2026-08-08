import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Input } from "@/renderer/components/ui/input";
import { Label } from "@/renderer/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/renderer/components/ui/toggle-group";
import { Separator } from "@/renderer/components/ui/separator";
import { Avatar, AvatarFallback } from "@/renderer/components/ui/avatar";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { MicCheck } from "@/renderer/components/MicCheck";
import { CostIndicator } from "@/renderer/components/CostIndicator";
import { useTheme } from "@/renderer/lib/use-theme";
import { api, setApiKey, clearApiKey, hasApiKey, type Persona, type Preset } from "@/renderer/lib/api";
import { isBrowserVoiceSupported } from "@/renderer/voice/BrowserVoiceManager";
import { toast } from "sonner";

interface LobbyProps {
  onStart: (preset: Preset, persona: Persona, sessionMode: string, turnTakingMode: string) => void;
}

export function Lobby({ onStart }: LobbyProps) {
  const [theme, toggleTheme] = useTheme();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [sessionMode, setSessionMode] = useState("exam");
  const [turnTakingMode, setTurnTakingMode] = useState("ptt");
  const [micChecked, setMicChecked] = useState(false);
  const [apiKey, setApiKeyState] = useState<string>(
    () => localStorage.getItem("ai_coach_api_key") ?? ""
  );
  const [keySaved, setKeySaved] = useState<boolean>(() => hasApiKey());
  const [loading, setLoading] = useState(false);
  const hasKey = keySaved && apiKey.trim().length > 0;

  useEffect(() => {
    if (!hasKey) return;
    setLoading(true);
    Promise.all([
      api.getPresets().catch((e) => { toast.error("Failed to load presets", { description: e instanceof Error ? e.message : undefined }); return []; }),
      api.getPersonas().catch((e) => { toast.error("Failed to load personas", { description: e instanceof Error ? e.message : undefined }); return []; }),
    ]).then(([p, ps]) => {
      setPresets(p);
      setPersonas(ps);
      setLoading(false);
    });
  }, [hasKey]);

  const selectedPreset = presets.find((p) => p.id === selectedPresetId);
  const selectedPersona = personas.find((p) => p.id === selectedPreset?.persona_id);

  const handleSaveKey = () => {
    setApiKey(apiKey.trim());
    setKeySaved(true);
    toast.success("API key saved");
  };

  const handleClearKey = () => {
    clearApiKey();
    setApiKeyState("");
    setKeySaved(false);
    setPresets([]);
    setPersonas([]);
    toast.info("API key cleared");
  };

  return (
    <div className="min-h-screen bg-background p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">AI Interview Coach</h1>
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
          {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </Button>
      </div>

      {!hasKey ? (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-sm">Backend API Key</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Required once to reach the AI Coach backend (your local dev server or
              Heroku deployment). It is the <code>API_KEY</code> from your backend
              config — for Heroku: <code>heroku config:get API_KEY -a ai-coach-backend</code>.
              Stored only on this device.
            </p>
            <div className="flex gap-2">
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKeyState(e.target.value)}
                placeholder="Paste backend API key"
                onKeyDown={(e) => e.key === "Enter" && apiKey.trim() && handleSaveKey()}
              />
              <Button onClick={handleSaveKey} disabled={!apiKey.trim()}>
                Save
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex items-center justify-between mb-4">
          <Badge variant="secondary">Backend API key set</Badge>
          <Button variant="ghost" size="sm" onClick={handleClearKey}>
            Change key
          </Button>
        </div>
      )}

      {hasKey && (
        <>
          <Card className="mb-4">
            <CardHeader>
              <CardTitle className="text-sm">Choose Interview Preset</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 p-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-64" />
                    </div>
                    <Skeleton className="h-5 w-12 rounded-full" />
                  </div>
                ))
              ) : (
                presets.map((p) => {
                  const persona = personas.find((per) => per.id === p.persona_id);
                  const selected = selectedPresetId === p.id;
                  return (
                    <Card
                      key={p.id}
                      onClick={() => setSelectedPresetId(p.id)}
                      className={`cursor-pointer transition-colors ${
                        selected ? "border-primary bg-accent" : "hover:border-muted-foreground"
                      }`}
                    >
                      <CardContent className="flex justify-between items-start gap-3 p-3">
                        <div className="flex items-center gap-3">
                          {persona && (
                            <Avatar className="w-10 h-10">
                              <AvatarFallback>{persona.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                            </Avatar>
                          )}
                          <div>
                            <p className="font-medium text-sm">{p.name}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {persona?.name ?? "—"} • {persona?.personality ?? "—"} • {p.duration_minutes}min • {p.question_count} questions
                            </p>
                          </div>
                        </div>
                        <Badge variant="secondary">{p.session_mode}</Badge>
                      </CardContent>
                    </Card>
                  );
                })
              )}
              {!loading && presets.length === 0 && (
                <p className="text-sm text-muted-foreground italic">No presets found. Check your backend.</p>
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
                  <ToggleGroupItem
                    value="practice"
                    disabled={!isBrowserVoiceSupported()}
                  >
                    Practice (Free — browser voice)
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
                  <ToggleGroupItem value="vad">Auto-detect</ToggleGroupItem>
                  <ToggleGroupItem value="manual">Manual</ToggleGroupItem>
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

          {!micChecked && selectedPreset && (
            <Card className="mb-4">
              <CardContent className="pt-6">
                <MicCheck onConfirm={() => setMicChecked(true)} />
              </CardContent>
            </Card>
          )}

          <Button
            size="lg"
            className="w-full"
            disabled={!selectedPreset || !micChecked || loading}
            onClick={() => {
              if (selectedPreset && selectedPersona) {
                onStart(selectedPreset, selectedPersona, sessionMode, turnTakingMode);
              }
            }}
          >
            Start Interview
          </Button>
        </>
      )}
    </div>
  );
}