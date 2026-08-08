import { Check, Mic } from "lucide-react";
import { Button } from "@/renderer/components/ui/button";
import { Badge } from "@/renderer/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/renderer/components/ui/toggle-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/renderer/components/ui/alert-dialog";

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
      <ToggleGroup
        type="single"
        value={mode}
        onValueChange={(v) => v && onModeChange(v as TurnMode)}
        variant="outline"
        size="sm"
      >
        <ToggleGroupItem value="ptt">Push-to-Talk</ToggleGroupItem>
        <ToggleGroupItem value="vad">Auto-detect</ToggleGroupItem>
        <ToggleGroupItem value="manual">Manual</ToggleGroupItem>
      </ToggleGroup>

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
            <Check className="w-5 h-5 mr-2" />
            Done
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="lg">
              End Session
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>End this interview?</AlertDialogTitle>
              <AlertDialogDescription>
                Your session will wrap up and return you to the lobby. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={onEndSession}>End Session</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {mode === "ptt" && (
        <Badge variant="outline" className="text-xs">
          Or hold Spacebar
        </Badge>
      )}
      {mode === "vad" && (
        <Badge variant="outline" className="text-xs">
          Just speak — the interviewer responds when you pause
        </Badge>
      )}
      {mode === "manual" && (
        <Badge variant="outline" className="text-xs">
          Speak freely, tap Done when finished
        </Badge>
      )}
    </div>
  );
}