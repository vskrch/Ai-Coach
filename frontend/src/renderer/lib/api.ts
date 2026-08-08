const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:8000";

function getApiKey(): string {
  // No fallback: if no key is stored the user must set it in the Lobby.
  return localStorage.getItem("ai_coach_api_key") ?? "";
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
  realtime_session_id: string;
}

export interface StateTransitionResponse {
  session_id: string;
  from_state: string;
  to_state: string;
}

export const api = {
  async getPresets(): Promise<Preset[]> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/presets`, { headers: headers() });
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

  async saveTranscriptSegment(
    sessionId: string,
    speaker: string,
    text: string,
    startMs: number,
    endMs: number
  ): Promise<void> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/transcript/segment`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        session_id: sessionId,
        speaker,
        text,
        start_ms: startMs,
        end_ms: endMs,
      }),
    });
    await checkOk(resp);
  },

  async getCost(sessionId: string): Promise<{ cost_usd: number; cost_unverified: boolean }> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/cost`, {
      headers: headers(),
    });
    return checkOk(resp).then((r) => r.json());
  },

  async recordCost(
    sessionId: string,
    data: { tokens_in: number; tokens_out: number; audio_duration_seconds: number }
  ): Promise<void> {
    const resp = await fetch(`${BACKEND_URL}/api/v2/voice/session/${sessionId}/cost/record`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ ...data, transport: "realtime_api" }),
    });
    await checkOk(resp);
  },

  async reportError(
    sessionId: string,
    errorType: string,
    detail: string = ""
  ): Promise<unknown> {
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
};
