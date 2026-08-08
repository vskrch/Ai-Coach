type SSEEvent = {
  type: string;
  seq: number;
  [key: string]: unknown;
};

type SSECallback = (event: SSEEvent) => void;
type SSEFailCallback = () => void;

export class SSEManager {
  private eventSource: EventSource | null = null;
  private reconnectAttempts = 0;
  private maxAttempts = 5;
  private backoffBaseMs = 1000;
  private lastSeq = 0;
  private baseUrl: string;
  private sessionId: string;
  private onEvent: SSECallback;
  private onFail: SSEFailCallback;

  constructor(
    baseUrl: string,
    sessionId: string,
    onEvent: SSECallback,
    onFail: SSEFailCallback
  ) {
    this.baseUrl = baseUrl;
    this.sessionId = sessionId;
    this.onEvent = onEvent;
    this.onFail = onFail;
  }

  connect(): void {
    const url = `${this.baseUrl}/api/v2/voice/sse/events?session_id=${this.sessionId}&since=${this.lastSeq}`;
    this.eventSource = new EventSource(url);

    this.eventSource.onmessage = (e: MessageEvent) => {
      try {
        const event: SSEEvent = JSON.parse(e.data);
        this.lastSeq = Math.max(this.lastSeq, event.seq ?? 0);
        this.onEvent(event);
      } catch {
        // ignore parse errors
      }
    };

    this.eventSource.onerror = () => {
      void this.reconnect();
    };
  }

  private async reconnect(): Promise<void> {
    this.eventSource?.close();

    if (this.reconnectAttempts >= this.maxAttempts) {
      this.onFail();
      return;
    }

    await new Promise((r) => setTimeout(r, this.backoffBaseMs * 2 ** this.reconnectAttempts));
    this.reconnectAttempts++;
    await this.resyncState();
    this.connect();
  }

  private async resyncState(): Promise<void> {
    try {
      const resp = await fetch(
        `${this.baseUrl}/api/v2/voice/session/${this.sessionId}/state`,
        { headers: { Authorization: `Bearer ${this.getApiKey()}` } }
      );
      if (resp.ok) {
        const data = await resp.json();
        this.onEvent({
          type: "state_resync",
          seq: this.lastSeq,
          current_state: data.current_state,
          state_context: data.state_context,
        });
      }
    } catch {
      // resync best-effort
    }
  }

  private getApiKey(): string {
    return localStorage.getItem("ai_coach_api_key") ?? "";
  }

  disconnect(): void {
    this.eventSource?.close();
    this.eventSource = null;
  }
}