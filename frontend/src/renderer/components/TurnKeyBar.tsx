import { Mic } from "lucide-react";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";

type TurnMode = "ptt" | "vad" | "manual";

interface TurnKeyBarProps {
  mode: TurnMode;
  isHolding: boolean;
  onModeChange: (mode: TurnMode) => void;
  onHoldStart: () => void;
  onHoldEnd: () => void;
  onDoneTap: () => void;
  onEndSession: () => void;
}

export function TurnKeyBar({
  mode,
  isHolding,
  onModeChange,
  onHoldStart,
  onHoldEnd,
  onDoneTap,
  onEndSession,
}: TurnKeyBarProps) {
  return (
    <div className="flex flex-col gap-3 items-center">
      <div className="flex gap-2">
        <button
          onClick={() => onModeChange("ptt")}
          className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
            mode === "ptt"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-transparent text-slate-600 border-slate-300"
          }`}
        >
          Push-to-Talk
        </button>
        <button
          disabled
          title="Coming in P1"
          className={`px-3 py-1 rounded-md text-xs font-medium border opacity-40 cursor-not-allowed bg-transparent text-slate-600 border-slate-300`}
        >
          Auto-detect
        </button>
        <button
          disabled
          title="Coming in P2"
          className={`px-3 py-1 rounded-md text-xs font-medium border opacity-40 cursor-not-allowed bg-transparent text-slate-600 border-slate-300`}
        >
          Manual
        </button>
      </div>

      <div className="flex gap-2 items-center">
        {mode === "ptt" && (
          <Button
            variant={isHolding ? "destructive" : "default"}
            size="lg"
            onPointerDown={onHoldStart}
            onPointerUp={onHoldEnd}
            onPointerLeave={onHoldEnd}
          >
            <Mic className="w-5 h-5 mr-2" />
            {isHolding ? "Speaking..." : "Hold to Talk"}
          </Button>
        )}
        {mode === "manual" && (
          <Button variant="default" size="lg" onClick={onDoneTap}>
            Done ✓
          </Button>
        )}
        <Button variant="outline" size="lg" onClick={onEndSession}>
          End Session
        </Button>
      </div>
      {mode === "ptt" && (
        <Badge variant="outline" className="text-xs">
          Or hold Spacebar
        </Badge>
      )}
    </div>
  );
}