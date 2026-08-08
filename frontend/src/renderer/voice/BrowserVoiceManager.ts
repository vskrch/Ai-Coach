// In-browser voice agent: SpeechRecognition (STT) + speechSynthesis (TTS).
// Zero API cost — powers the free practice mode. Chrome/Edge/Safari only.

// Minimal structural types — SpeechRecognition isn't in lib.dom yet.
type RecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
};

type SpeechRecognitionResultEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

type RecognitionCtor = new () => RecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isBrowserVoiceSupported(): boolean {
  return getRecognitionCtor() !== null && "speechSynthesis" in window;
}

export class BrowserVoiceManager {
  private recognition: RecognitionLike | null = null;
  private onCandidateText: (final: boolean, text: string) => void;

  constructor(onCandidateText: (final: boolean, text: string) => void) {
    this.onCandidateText = onCandidateText;
  }

  speak(text: string): Promise<void> {
    return new Promise((resolve) => {
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.05;
      utter.pitch = 1;
      const voice = this.pickVoice();
      if (voice) utter.voice = voice;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      speechSynthesis.cancel();
      speechSynthesis.speak(utter);
    });
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    const voices = speechSynthesis.getVoices();
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("en") && v.localService) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
      null
    );
  }

  startListening(): void {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    this.recognition = new Ctor();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = "en-US";
    this.recognition.onresult = (e: SpeechRecognitionResultEventLike) => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += text;
        else interim += text;
      }
      if (final.trim()) this.onCandidateText(true, final.trim());
      if (interim.trim()) this.onCandidateText(false, interim.trim());
    };
    this.recognition.onerror = () => {
      // transient network/abort errors; caller decides what to show
      this.onCandidateText(true, "");
    };
    try {
      this.recognition.start();
    } catch {
      // already started — ignore
    }
  }

  stopListening(): void {
    try {
      this.recognition?.stop();
    } catch {
      // noop
    }
    this.recognition = null;
  }

  dispose(): void {
    speechSynthesis.cancel();
    this.stopListening();
  }
}
