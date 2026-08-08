import { Check } from "lucide-react";
import { Badge } from "@/renderer/components/ui/badge";
import { Separator } from "@/renderer/components/ui/separator";

interface StateBreadcrumbProps {
  currentState: string;
  questionIndex: number;
  totalQuestions: number;
}

const STATES = [
  { key: "intro", label: "Intro" },
  { key: "question_asked", label: "Question" },
  { key: "candidate_answering", label: "Answering" },
  { key: "follow_up", label: "Follow-up" },
  { key: "transition", label: "Transition" },
  { key: "wrap_up", label: "Wrap-up" },
  { key: "debrief", label: "Debrief" },
];

export function StateBreadcrumb({ currentState, questionIndex, totalQuestions }: StateBreadcrumbProps) {
  const activeIdx = STATES.findIndex((s) => s.key === currentState);

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {STATES.map((state, idx) => {
        const isActive = idx === activeIdx;
        const isCompleted = idx < activeIdx;
        const isUpcoming = idx > activeIdx;

        return (
          <div key={state.key} className="flex items-center gap-1">
            {idx > 0 && <Separator orientation="vertical" className="h-3" />}
            <Badge
              variant={isActive ? "default" : "outline"}
              className={
                isActive
                  ? "animate-pulse"
                  : isCompleted
                    ? "opacity-50"
                    : isUpcoming
                      ? "opacity-30"
                      : ""
              }
            >
              {isCompleted && <Check className="w-3 h-3 inline" />}
              {state.label === "Question" && isActive
                ? `Q${questionIndex}/${totalQuestions}`
                : state.label}
            </Badge>
          </div>
        );
      })}
    </div>
  );
}