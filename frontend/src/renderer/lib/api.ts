// VITE_BACKEND_URL overrides; otherwise same-origin when served over https
// (Heroku static hosting) or localhost:8000 for dev/Electron.
const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL ??
  (window.location.protocol === "https:" ? window.location.origin : "http://localhost:8000");

function getApiKey(): string {
  return localStorage.getItem("ai_coach_api_key") ?? "";
}

export function hasApiKey(): boolean {
  return getApiKey().trim().length > 0;
}

export function setApiKey(key: string): void {
  localStorage.setItem("ai_coach_api_key", key.trim());
}

export function clearApiKey(): void {
  localStorage.removeItem("ai_coach_api_key");
}

async function checkOk(resp: Response): Promise<Response> {
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const body = await resp.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // non-JSON error body
    }
    throw new Error(detail);
  }
  return resp;
}

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getApiKey()}`,
  };
}

export interface Persona {
  id: string;
  name: string;
  culture: string;
  seniority: string;
  personality: string;
  voice_id: string;
  is_default: boolean;
}

export interface Preset {
  id: string;
  name: string;
  version: number;
  persona_id: string | null;
  question_types: string[];
  duration_minutes: number;
  question_count: number;
  max_followup_depth: number;
  difficulty_curve: string;
  turn_taking_mode: string;
  session_mode: string;
  coaching_signals_enabled: boolean;
  is_default: boolean;
}

export interface SessionCreateResponse {
  session_id: string;
  ephemeral_key: string;
  ice_servers: RTCIceServer[];
  realtime_session_id: string | null;
  sdp_endpoint: string | null;
  practice: boolean;
}

export interface StateTransitionResponse {
  session_id: string;
  from_state: string;
  to_state: string;
}

export interface SessionState {
  session_id: string;
  current_state: string;
  state_context: Record<string, unknown>;
}

export interface SessionCost {
  cost_usd: number;
  cost_unverified: boolean;
}

export interface CostRecordData {
  tokens_in: number;
  tokens_out: number;
  audio_duration_seconds: number;
}

export interface TranscriptSegmentRecord {
  id: string;
  speaker: string;
  text: string;
  start_ms: number;
  end_ms: number;
  confidence: number;
  is_final: boolean;
}

export interface ErrorRecoveryResponse {
  recovered?: boolean;
  token?: string | null;
  fallback?: string | null;
  action?: string;
  message?: string;
  from?: string;
  to?: string;
  reason?: string;
}

export interface HealthStatus {
  status: string;
  version: string;
}

export interface SessionMeta {
  started_at: string | null;
  ended_at: string | null;
  cost_usd: number;
  cost_unverified: boolean;
  session_mode: string;
}

export const api = {
  async getHealth(): Promise<HealthStatus> {
    const resp = await fetch(`${BACKEND_URL}/health`);
    return checkOk(resp).then((r) => r.json());
  },

  async getPresets(): Promise<Preset[]> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets`, { headers: headers() });
    return checkOk(resp).then((r) => r.json());
  },

  async getPreset(id: string): Promise<Preset> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets/${id}`, { headers: headers() });
    return checkOk(resp).then((r) => r.json());
  },

  async createPreset(data: Partial<Preset> & { name: string }): Promise<{ id: string; name: string }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(data),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async updatePreset(id: string, data: Partial<Preset>): Promise<{ id: string; updated: boolean }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets/${id}`, {
      method: "PUT",
      headers: headers(),
      body: JSON.stringify(data),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async deletePreset(id: string): Promise<{ deleted: boolean }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets/${id}`, {
      method: "DELETE",
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async getPersonas(): Promise<Persona[]> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/personas`, { headers: headers() });
    return checkOk(resp).then((r) => r.json());
  },

  async createSession(
    personaId: string,
    presetId: string,
    sessionMode: string,
    turnTakingMode: string
  ): Promise<SessionCreateResponse> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/create`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        persona_id: personaId,
        preset_id: presetId,
        session_mode: sessionMode,
        turn_taking_mode: turnTakingMode,
      }),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async transitionState(
    sessionId: string,
    event: string,
    context: Record<string, unknown> = {}
  ): Promise<StateTransitionResponse> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/state/transition`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        session_id: sessionId,
        event,
        context,
        timestamp_ms: Date.now(),
      }),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async getSessionState(sessionId: string): Promise<SessionState> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/state`, {
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async getSessionMeta(sessionId: string): Promise<SessionMeta> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/meta`, {
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async reportError(
    sessionId: string,
    errorType: "connection_drop" | "mic_error" | "api_error",
    detail: string = ""
  ): Promise<ErrorRecoveryResponse> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/state/error`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        session_id: sessionId,
        event: "error",
        context: { type: errorType, detail },
        timestamp_ms: Date.now(),
      }),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async getCost(sessionId: string): Promise<SessionCost> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/cost`, {
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async recordCost(sessionId: string, data: CostRecordData): Promise<{ recorded: boolean; cost_usd: number }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/cost/record`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ ...data, transport: "realtime_api" }),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async saveTranscriptSegment(
    sessionId: string,
    speaker: string,
    text: string,
    startMs: number,
    endMs: number,
    confidence: number = 1.0,
    isFinal: boolean = true
  ): Promise<{ id: string; text: string }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/transcript/segment`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        session_id: sessionId,
        speaker,
        text,
        start_ms: startMs,
        end_ms: endMs,
        confidence,
        is_final: isFinal,
      }),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async getTranscript(sessionId: string): Promise<TranscriptSegmentRecord[]> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/transcript/${sessionId}`, {
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async correctTranscript(
    segmentId: string,
    originalText: string,
    correctedText: string
  ): Promise<{ id: string; corrected: boolean }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/transcript/correct`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        segment_id: segmentId,
        original_text: originalText,
        corrected_text: correctedText,
      }),
    });
    return checkOk(resp).then((r) => r.json());
  },
};