from uuid import UUID

from fastapi import HTTPException, Request, Security
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.models import VoiceSession

bearer_scheme = HTTPBearer(auto_error=False)

# SSE uses session_id as a capability token (EventSource cannot send headers).
SSE_PATH_PREFIX = "/api/v2/voice/sse/"


class ApiKeyMiddleware:
    """Pure-ASGI auth gate for all /api/v2/* routes (COMPAT-004).

    Skips:
      - OPTIONS (CORS preflight must reach the CORS middleware)
      - /api/v2/voice/sse/* (capability-token auth enforced in verify_sse_capability)
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = scope.get("method", "")

        if (
            path.startswith("/api/v2")
            and not path.startswith(SSE_PATH_PREFIX)
            and method != "OPTIONS"
        ):
            headers = dict(scope.get("headers", []))
            auth = headers.get(b"authorization", b"")
            token = auth[len(b"Bearer ") :].decode() if auth.startswith(b"Bearer ") else ""
            if token != settings.api_key:
                response = JSONResponse(
                    {"detail": "Invalid or missing API key"}, status_code=401
                )
                await response(scope, receive, send)
                return

        await self.app(scope, receive, send)


async def verify_api_key(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
) -> str:
    """Shared-secret bearer token. Defense-in-depth on top of ApiKeyMiddleware."""
    if credentials is None or credentials.credentials != settings.api_key:
        raise HTTPException(status_code=401, detail="Invalid or missing API key")
    return credentials.credentials


async def verify_sse_capability(request: Request) -> str:
    """SSE capability token: session_id must be a valid UUID of an existing session.

    Uses its own session instead of Depends(get_db) so early 401s (missing /
    malformed session_id) don't touch the DB, and so the endpoint stays fast.
    """
    raw = request.query_params.get("session_id")
    if not raw:
        raise HTTPException(status_code=401, detail="Missing session_id")
    try:
        session_uuid = UUID(raw)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid session_id")

    from app.db import async_session

    async with async_session() as session:
        existing = await session.get(VoiceSession, session_uuid)
    if existing is None:
        raise HTTPException(status_code=401, detail="Unknown session_id")
    return raw
