export interface TranscriptSegment {
  id: string;
  speaker: "interviewer" | "candidate";
  text: string;
  startMs: number;
  endMs: number;
  isFinal: boolean;
}

interface RealtimeEvent {
  type: string;
  delta?: string;
  transcript?: string;
  [key: string]: unknown;
}

type TranscriptCallback = (segments: TranscriptSegment[]) => void;
type SaveSegmentFn = (speaker: string, text: string, startMs: number, endMs: number) => Promise<unknown>;

export class TranscriptManager {
  private segments: TranscriptSegment[] = [];
  private currentDelta = "";
  private currentSpeaker: "interviewer" | "candidate" = "interviewer";
  private onUpdate: TranscriptCallback;
  private saveSegment: SaveSegmentFn;
  private sessionStartMs = Date.now();

  constructor(onUpdate: TranscriptCallback, saveSegment: SaveSegmentFn) {
    this.onUpdate = onUpdate;
    this.saveSegment = saveSegment;
  }

  handleRealtimeEvent = (event: RealtimeEvent): void => {
    switch (event.type) {
      // GA names; beta names kept as fallback.
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
        this.currentSpeaker = "interviewer";
        this.currentDelta += event.delta ?? "";
        this.emitLive();
        break;
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done":
        this.finalizeSegment("interviewer", event.transcript ?? this.currentDelta);
        break;
      case "conversation.item.input_audio_transcription.completed":
        this.finalizeSegment("candidate", event.transcript ?? "");
        break;
    }
  };

  private emitLive(): void {
    this.onUpdate([
      ...this.segments,
      {
        id: "live",
        speaker: this.currentSpeaker,
        text: this.currentDelta,
        startMs: Date.now() - this.sessionStartMs,
        endMs: 0,
        isFinal: false,
      },
    ]);
  }

  private finalizeSegment(speaker: "interviewer" | "candidate", text: string): void {
    if (!text.trim()) return;
    const now = Date.now() - this.sessionStartMs;
    const segment: TranscriptSegment = {
      id: `seg-${this.segments.length}`,
      speaker,
      text,
      startMs: now,
      endMs: now,
      isFinal: true,
    };
    this.segments.push(segment);
    this.currentDelta = "";
    this.onUpdate([...this.segments]);
    void this.saveSegment(speaker, text, segment.startMs, segment.endMs).catch(() => {});
  }

  getSegments(): TranscriptSegment[] {
    return this.segments;
  }
}