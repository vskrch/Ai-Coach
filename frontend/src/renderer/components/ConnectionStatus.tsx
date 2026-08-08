import { Badge } from "@/renderer/components/ui/badge";

interface ConnectionStatusProps {
  state: RTCPeerConnectionState | null;
}

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const config: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    connected: { label: "Connected", variant: "default" },
    connecting: { label: "Connecting...", variant: "secondary" },
    disconnected: { label: "Disconnected", variant: "destructive" },
    failed: { label: "Failed", variant: "destructive" },
    closed: { label: "Closed", variant: "outline" },
    new: { label: "New", variant: "secondary" },
  };

  const c = state ? config[state] ?? { label: state, variant: "outline" as const } : { label: "No connection", variant: "outline" as const };

  return <Badge variant={c.variant}>{c.label}</Badge>;
}