"""Auth tests: ApiKeyMiddleware, verify_api_key dependency, real app routes."""
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.auth import ApiKeyMiddleware, verify_api_key
from app.config import settings

# --- verify_api_key dependency (in isolation) ---

dep_app = FastAPI()


@dep_app.get("/protected")
async def protected(_key: str = Depends(verify_api_key)):
    return {"ok": True}


def test_no_key_returns_401():
    client = TestClient(dep_app)
    resp = client.get("/protected")
    assert resp.status_code == 401


def test_wrong_key_returns_401():
    client = TestClient(dep_app)
    resp = client.get("/protected", headers={"Authorization": "Bearer wrong-key"})
    assert resp.status_code == 401


def test_correct_key_returns_200():
    client = TestClient(dep_app)
    resp = client.get("/protected", headers={"Authorization": f"Bearer {settings.api_key}"})
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


# --- ApiKeyMiddleware (in isolation, full 401/200 matrix) ---

mw_app = FastAPI()
mw_app.add_middleware(ApiKeyMiddleware)


@mw_app.get("/api/v2/presets")
async def mw_presets():
    return {"presets": []}


@mw_app.get("/api/v2/voice/transcript/{sid}")
async def mw_transcript(sid: str):
    return {"sid": sid}


@mw_app.get("/api/v2/voice/sse/events")
async def mw_sse():
    return {"stream": True}


@mw_app.get("/health")
async def mw_health():
    return {"status": "ok"}


def _auth_headers() -> dict:
    return {"Authorization": f"Bearer {settings.api_key}"}


def test_middleware_rejects_without_key():
    client = TestClient(mw_app)
    for path in ["/api/v2/presets", "/api/v2/voice/transcript/abc"]:
        assert client.get(path).status_code == 401, path


def test_middleware_rejects_wrong_key():
    client = TestClient(mw_app)
    resp = client.get("/api/v2/presets", headers={"Authorization": "Bearer nope"})
    assert resp.status_code == 401


def test_middleware_allows_correct_key():
    client = TestClient(mw_app)
    resp = client.get("/api/v2/presets", headers=_auth_headers())
    assert resp.status_code == 200


def test_middleware_passes_non_v2_paths():
    client = TestClient(mw_app)
    assert client.get("/health").status_code == 200


def test_middleware_passes_options_preflight():
    client = TestClient(mw_app)
    resp = client.options(
        "/api/v2/presets",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert resp.status_code != 401


def test_middleware_passes_sse_path():
    # SSE uses session_id as capability token, not the API key.
    client = TestClient(mw_app)
    assert client.get("/api/v2/voice/sse/events").status_code == 200


# --- Real app: every /api/v2 route is gated (C1 regression) ---

from app.main import app as real_app  # noqa: E402

real_client = TestClient(real_app)

V2_PATHS = [
    "/api/v2/presets",
    "/api/v2/personas",
    "/api/v2/voice/transcript/00000000-0000-0000-0000-000000000000",
    "/api/v2/voice/session/00000000-0000-0000-0000-000000000000/state",
    "/api/v2/voice/session/00000000-0000-0000-0000-000000000000/cost",
]


def test_real_app_v2_get_routes_require_key():
    for path in V2_PATHS:
        resp = real_client.get(path)
        assert resp.status_code == 401, f"{path} returned {resp.status_code}"


def test_real_app_v2_post_routes_require_key():
    post_bodies = [
        (
            "/api/v2/voice/session/create",
            {
                "persona_id": str(settings.api_key)[:36],
                "preset_id": "00000000-0000-0000-0000-000000000000",
            },
        ),
        (
            "/api/v2/voice/transcript/segment",
            {
                "session_id": "00000000-0000-0000-0000-000000000000",
                "speaker": "interviewer",
                "text": "x",
            },
        ),
        (
            "/api/v2/voice/state/transition",
            {"session_id": "00000000-0000-0000-0000-000000000000", "event": "session_start"},
        ),
        ("/api/v2/presets", {"name": "x"}),
    ]
    for path, body in post_bodies:
        resp = real_client.post(path, json=body)
        assert resp.status_code == 401, f"POST {path} returned {resp.status_code}"


def test_real_app_health_open():
    assert real_client.get("/health").status_code == 200


def test_real_app_sse_requires_capability_token():
    # Passes middleware (SSE prefix) but must fail the capability check.
    assert real_client.get("/api/v2/voice/sse/events").status_code == 401
    assert real_client.get("/api/v2/voice/sse/events?session_id=not-a-uuid").status_code == 401


if __name__ == "__main__":
    test_no_key_returns_401()
    test_wrong_key_returns_401()
    test_correct_key_returns_200()
    test_middleware_rejects_without_key()
    test_middleware_rejects_wrong_key()
    test_middleware_allows_correct_key()
    test_middleware_passes_non_v2_paths()
    test_middleware_passes_options_preflight()
    test_middleware_passes_sse_path()
    test_real_app_v2_get_routes_require_key()
    test_real_app_v2_post_routes_require_key()
    test_real_app_health_open()
    test_real_app_sse_requires_capability_token()
    print("All auth tests passed.")
