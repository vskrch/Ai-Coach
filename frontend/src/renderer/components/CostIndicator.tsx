import { Badge } from "@/renderer/components/ui/badge";

interface CostIndicatorProps {
  costUsd: number;
  sessionMode: string;
}

export function CostIndicator({ costUsd, sessionMode }: CostIndicatorProps) {
  if (sessionMode === "practice") {
    return <Badge variant="secondary">Practice Mode — Free</Badge>;
  }
  return (
    <Badge variant="secondary" title="Exam Mode: ~$0.30/min">
      ${costUsd.toFixed(2)}
    </Badge>
  );
}