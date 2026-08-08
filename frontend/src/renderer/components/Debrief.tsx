import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/renderer/components/ui/card";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { Avatar, AvatarFallback } from "@/renderer/components/ui/avatar";
import { Separator } from "@/renderer/components/ui/separator";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Skeleton } from "@/renderer/components/ui/skeleton";
import { Download, RotateCcw, Clock, DollarSign, MessageSquare, CheckCircle2 } from "lucide-react";
import { api, type Persona, type Preset, type TranscriptSegmentRecord } from "@/renderer/lib/api";
import { toast } from "sonner";

interface DebriefProps {
  sessionId: string;
  preset: Preset;
  persona: Persona;
  onRestart: () => void;
}

export function Debrief({ sessionId, preset, persona, onRestart }: DebriefProps) {
  const [transcript, setTranscript] = useState<TranscriptSegmentRecord[]>([]);
  const [cost, setCost] = useState<{ cost_usd: number; cost_unverified: boolean } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [t, c] = await Promise.all([
          api.getTranscript(sessionId),
          api.getCost(sessionId),
        ]);
        if (cancelled) return;
        setTranscript(t);
        setCost(c);
      } catch {
        if (!cancelled) toast.error("Failed to load debrief data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [sessionId]);

  const exportTranscript = () => {
    const lines = transcript.map((seg) => {
      const speaker = seg.speaker === "interviewer" ? persona.name : "You";
      return `[${seg.speaker}] ${speaker}: ${seg.text}`;
    });
    const header = [
      `AI Interview Coach — Session Debrief`,
      `Persona: ${persona.name} (${persona.culture}, ${persona.seniority})`,
      `Preset: ${preset.name} (${preset.duration_minutes}min, ${preset.question_count} questions)`,
      `Cost: $${cost?.cost_usd.toFixed(2) ?? "0.00"}`,
      ``,
      `--- Transcript ---`,
      ``,
    ].join("\n");
    const blob = new Blob([header + lines.join("\n\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interview-${sessionId.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Transcript exported");
  };

  const interviewerCount = transcript.filter((s) => s.speaker === "interviewer").length;
  const candidateCount = transcript.filter((s) => s.speaker === "candidate").length;

  return (
    <div className="min-h-screen bg-background p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-8 h-8 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Session Debrief</h1>
            <p className="text-sm text-muted-foreground">Interview complete</p>
          </div>
        </div>
        <Button variant="outline" onClick={onRestart}>
          <RotateCcw className="w-4 h-4 mr-2" />
          New Interview
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="pt-6 flex items-center gap-3">
            <DollarSign className="w-5 h-5 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Total Cost</p>
              {loading ? (
                <Skeleton className="h-6 w-16" />
              ) : (
                <p className="text-lg font-semibold">${cost?.cost_usd.toFixed(2) ?? "0.00"}</p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center gap-3">
            <Clock className="w-5 h-5 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Duration</p>
              <p className="text-lg font-semibold">{preset.duration_minutes}min</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center gap-3">
            <MessageSquare className="w-5 h-5 text-muted-foreground" />
            <div>
              <p className="text-xs text-muted-foreground">Exchanges</p>
              {loading ? (
                <Skeleton className="h-6 w-16" />
              ) : (
                <p className="text-lg font-semibold">{interviewerCount + candidateCount}</p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 flex items-center gap-3">
            <Avatar className="w-8 h-8">
              <AvatarFallback>{persona.name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-xs text-muted-foreground">Interviewer</p>
              <p className="text-sm font-semibold">{persona.name}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {cost?.cost_unverified && (
        <Card className="mb-4 border-yellow-500/50">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Cost estimate may be unverified — some responses lacked usage metadata.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Transcript</CardTitle>
          <Button variant="outline" size="sm" onClick={exportTranscript} disabled={loading || transcript.length === 0}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
        </CardHeader>
        <Separator />
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ))}
            </div>
          ) : transcript.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-muted-foreground">No transcript recorded for this session.</p>
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="p-4 space-y-4">
                {transcript.map((seg) => (
                  <div key={seg.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={seg.speaker === "interviewer" ? "secondary" : "default"}>
                        {seg.speaker === "interviewer" ? persona.name : "You"}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {Math.floor(seg.start_ms / 60000)}:{((seg.start_ms / 1000) % 60).toFixed(0).padStart(2, "0")}
                      </span>
                    </div>
                    <p className="text-sm">{seg.text}</p>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}