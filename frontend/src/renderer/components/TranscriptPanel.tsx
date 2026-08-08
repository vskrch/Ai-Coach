import { useEffect, useRef } from "react";
import { Card } from "@/renderer/components/ui/card";
import { Badge } from "@/renderer/components/ui/badge";
import { Button } from "@/renderer/components/ui/button";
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
      <div className="flex justify-between items-center p-3 border-b border-slate-200">
        <h3 className="font-semibold text-sm">Live Transcript</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onScrollLockChange(!scrollLocked)}
        >
          {scrollLocked ? "📌 Locked" : "Auto-scroll"}
        </Button>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {segments.length === 0 && (
          <p className="text-sm text-slate-400 italic">Waiting for conversation to start...</p>
        )}
        {segments.map((seg) => (
          <div key={seg.id} className="mb-3">
            <div className="flex items-center gap-2 mb-1">
              <Badge variant={seg.speaker === "interviewer" ? "secondary" : "default"}>
                {seg.speaker === "interviewer" ? "🎤 Interviewer" : "👤 You"}
              </Badge>
              <span className="text-xs text-slate-400">{formatTime(seg.startMs)}</span>
            </div>
            <p className={`text-sm ${seg.isFinal ? "" : "text-slate-400 italic"}`}>
              {seg.text}
              {!seg.isFinal && <span className="animate-pulse">▊</span>}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}