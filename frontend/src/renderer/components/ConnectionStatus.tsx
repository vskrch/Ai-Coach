import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/renderer/components/ui/tooltip";
import { Badge } from "@/renderer/components/ui/badge";

interface ConnectionStatusProps {
  state: RTCPeerConnectionState | null;
}

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const config: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; tip: string }> = {
    connected: { label: "Connected", variant: "default", tip: "WebRTC peer connection is live." },
    connecting: { label: "Connecting...", variant: "secondary", tip: "Negotiating with OpenAI Realtime." },
    disconnected: { label: "Disconnected", variant: "destructive", tip: "Connection lost; auto-reconnect attempted." },
    failed: { label: "Failed", variant: "destructive", tip: "Connection failed; please restart the session." },
    closed: { label: "Closed", variant: "outline", tip: "Connection closed cleanly." },
    new: { label: "New", variant: "secondary", tip: "Awaiting ICE negotiation." },
  };

  const c = state ? config[state] ?? { label: state, variant: "outline" as const, tip: "" } : { label: "No connection", variant: "outline" as const, tip: "Session not yet started." };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={c.variant}>{c.label}</Badge>
      </TooltipTrigger>
      {c.tip && <TooltipContent><p>{c.tip}</p></TooltipContent>}
    </Tooltip>
  );
}