"""GA Realtime API signaling tests — payload shape and endpoint (no network)."""

import httpx
import pytest

from app.config import settings
from app.voice import signaling


def test_build_realtime_session_config_ptt_disables_turn_detection():
    cfg = signaling.build_realtime_session_config(
        {"system_prompt_template": "hello", "voice_id": "alloy"},
        {},
        turn_taking_mode="ptt",
    )
    assert cfg["type"] == "realtime"
    assert cfg["model"] == settings.realtime_model
    assert cfg["instructions"] == "hello"
    assert cfg["audio"]["output"]["voice"] == "alloy"
    assert cfg["audio"]["input"]["turn_detection"] is None
    assert cfg["audio"]["input"]["transcription"]["model"] == settings.realtime_whisper_model


def test_build_realtime_session_config_vad():
    cfg = signaling.build_realtime_session_config(
        {"system_prompt_template": "x", "voice_id": "alloy"},
        {},
        turn_taking_mode="vad",
        vad_config={"threshold": 0.7, "silence_duration_ms": 800},
    )
    td = cfg["audio"]["input"]["turn_detection"]
    assert td["type"] == "server_vad"
    assert td["threshold"] == 0.7
    assert td["silence_duration_ms"] == 800


def test_build_realtime_session_config_manual_disables_turn_detection():
    cfg = signaling.build_realtime_session_config(
        {"system_prompt_template": "x", "voice_id": "alloy"},
        {},
        turn_taking_mode="manual",
    )
    assert cfg["audio"]["input"]["turn_detection"] is None


@pytest.mark.asyncio
async def test_mint_client_secret_uses_ga_endpoint_and_shape(monkeypatch):
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["beta_header"] = request.headers.get("OpenAI-Beta")
        captured["body"] = request.read()
        return httpx.Response(
            200,
            json={
                "client_secret": {"value": "ek_test"},
                "session": {"id": "sess_123"},
                "expires_at": 9999999999,
            },
        )

    monkeypatch.setattr(
        signaling.settings,
        "realtime_base_url",
        "https://api.openai.com/v1/realtime",
    )
    transport = httpx.MockTransport(handler)
    real_async_client = httpx.AsyncClient

    def client_factory(*args, **kwargs):
        return real_async_client(transport=transport, *args, **kwargs)

    monkeypatch.setattr(signaling.httpx, "AsyncClient", client_factory)
    result = await signaling._mint_client_secret(
        {"type": "realtime", "model": "gpt-realtime-2.1"}
    )

    assert captured["url"].endswith("/v1/realtime/client_secrets")
    assert captured["beta_header"] is None  # GA: no beta header
    assert result == {"ephemeral_key": "ek_test", "realtime_session_id": "sess_123"}
    body = __import__("json").loads(captured["body"])
    assert body["session"]["model"] == "gpt-realtime-2.1"
    assert body["expires_after"]["seconds"] == signaling.EPHEMERAL_KEY_TTL_SECONDS


@pytest.mark.asyncio
async def test_create_new_token_requires_stored_config():
    with pytest.raises(ValueError):
        await signaling.create_new_token(None)
