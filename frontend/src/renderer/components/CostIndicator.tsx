import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/renderer/components/ui/tooltip";
import { Badge } from "@/renderer/components/ui/badge";

interface CostIndicatorProps {
  costUsd: number;
  sessionMode: string;
}

export function CostIndicator({ costUsd, sessionMode }: CostIndicatorProps) {
  if (sessionMode === "practice") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="secondary">Practice Mode — Free</Badge>
        </TooltipTrigger>
        <TooltipContent>
          <p>Practice sessions do not consume OpenAI Realtime credits.</p>
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="secondary">${costUsd.toFixed(2)}</Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p>Exam Mode: ~$0.30/min</p>
      </TooltipContent>
    </Tooltip>
  );
}