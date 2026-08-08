export type TurnMode = "ptt" | "vad" | "manual";
type StateTransitionFn = (event: string, context: Record<string, unknown>) => Promise<void>;

export class TurnManager {
  mode: TurnMode = "ptt";
  private isHolding = false;
  private onTransition: StateTransitionFn;
  private webrtcMute: (muted: boolean) => void;
  private sendToDataChannel: (msg: object) => void;

  constructor(
    onTransition: StateTransitionFn,
    webrtcMute: (muted: boolean) => void,
    sendToDataChannel: (msg: object) => void
  ) {
    this.onTransition = onTransition;
    this.webrtcMute = webrtcMute;
    this.sendToDataChannel = sendToDataChannel;
  }

  setMode(mode: TurnMode): void {
    this.mode = mode;
  }

  // PTT: keyboard
  onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === "Space" && !this.isHolding && this.mode === "ptt") {
      e.preventDefault();
      this.isHolding = true;
      void this.startSpeaking();
    }
  };

  onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === "Space" && this.isHolding && this.mode === "ptt") {
      e.preventDefault();
      this.isHolding = false;
      void this.endSpeaking();
    }
  };

  // PTT: button
  startSpeaking = async (): Promise<void> => {
    if (this.mode !== "ptt") return;
    this.webrtcMute(false);
    await this.onTransition("candidate_speech_started", {
      signal: "ptt_start",
      timestamp_ms: Date.now(),
    });
  };

  endSpeaking = async (): Promise<void> => {
    if (this.mode !== "ptt") return;
    this.webrtcMute(true);
    this.sendToDataChannel({ type: "input_audio_buffer.commit" });
    this.sendToDataChannel({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_audio", transcript: "" }],
      },
    });
    this.sendToDataChannel({ type: "response.create" });
    await this.onTransition("turn_end", {
      signal: "ptt_release",
      timestamp_ms: Date.now(),
    });
  };

  // Manual tap mode
  onDoneTap = async (): Promise<void> => {
    if (this.mode === "manual") {
      this.sendToDataChannel({ type: "input_audio_buffer.commit" });
      this.sendToDataChannel({
        type: "conversation.item.create",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_audio", transcript: "" }],
        },
      });
      this.sendToDataChannel({ type: "response.create" });
      await this.onTransition("turn_end", {
        signal: "manual_tap",
        timestamp_ms: Date.now(),
      });
    }
  };

  // Barge-in: candidate speaks while interviewer is talking
  onBargeIn = (): void => {
    this.sendToDataChannel({ type: "response.cancel" });
  };
}