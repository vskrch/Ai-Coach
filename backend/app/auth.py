from fastapi import HTTPException, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings

bearer_scheme = HTTPBearer(auto_error=False)


async def verify_api_key(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
) -> str:
    """Shared-secret bearer token. SSE uses session_id as capability token."""
    if request.url.path.startswith("/api/v2/sse"):
        return "sse"
    if credentials is None or credentials.credentials != settings.api_key:
        raise HTTPException(status_code=401, detail="Invalid or missing API key")
    return credentials.credentials


async def verify_sse_capability(request: Request) -> str:
    """SSE: EventSource can't send headers. session_id is the capability token."""
    session_id = request.query_params.get("session_id")
    if not session_id:
        raise HTTPException(status_code=401, detail="Missing session_id")
    return session_id
