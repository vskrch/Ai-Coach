import { HTMLAttributes } from "react";
import { cn } from "@/renderer/lib/utils";

export function Progress({ className, value, ...props }: HTMLAttributes<HTMLDivElement> & { value?: number }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-slate-200", className)} {...props}>
      <div
        className="h-full bg-slate-900 transition-all"
        style={{ width: `${Math.min(100, value ?? 0)}%` }}
      />
    </div>
  );
}