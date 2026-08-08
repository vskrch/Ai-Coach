import { useEffect, useRef } from "react";
import { Mic, Pin, PinOff, User } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/renderer/components/ui/card";
import { Badge } from "@/renderer/components/ui/badge";
import { Button } from "@/renderer/components/ui/button";
import { ScrollArea } from "@/renderer/components/ui/scroll-area";
import { Separator } from "@/renderer/components/ui/separator";
import type { TranscriptSegment } from "@/renderer/voice/TranscriptManager";

interface TranscriptPanelProps {
  segments: TranscriptSegment[];
  scrollLocked: boolean;
  onScrollLockChange: (locked: boolean) => void;
}

export function TranscriptPanel({ segments, scrollLocked, onScrollLockChange }: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollLocked && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [segments, scrollLocked]);

  const formatTime = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-3">
        <CardTitle className="text-sm">Live Transcript</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onScrollLockChange(!scrollLocked)}
        >
          {scrollLocked ? <Pin className="w-3.5 h-3.5 mr-1.5" /> : <PinOff className="w-3.5 h-3.5 mr-1.5" />}
          {scrollLocked ? "Locked" : "Auto-scroll"}
        </Button>
      </CardHeader>
      <Separator />
      <CardContent className="flex-1 p-0 overflow-hidden">
        <ScrollArea className="h-full">
          <div ref={scrollRef} className="p-4 space-y-3">
            {segments.length === 0 && (
              <p className="text-sm text-muted-foreground italic">Waiting for conversation to start...</p>
            )}
            {segments.map((seg) => (
              <div key={seg.id} className="mb-3">
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant={seg.speaker === "interviewer" ? "secondary" : "default"}>
                    {seg.speaker === "interviewer" ? (
                      <Mic className="w-3 h-3 mr-1" />
                    ) : (
                      <User className="w-3 h-3 mr-1" />
                    )}
                    {seg.speaker === "interviewer" ? "Interviewer" : "You"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{formatTime(seg.startMs)}</span>
                </div>
                <p className={`text-sm ${seg.isFinal ? "" : "text-muted-foreground italic"}`}>
                  {seg.text}
                  {!seg.isFinal && (
                    <span className="inline-block w-0.5 h-3.5 ml-0.5 bg-foreground/60 animate-pulse" />
                  )}
                </p>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}