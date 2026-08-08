"""Auth middleware tests using FastAPI TestClient."""
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.auth import verify_api_key
from app.config import settings

app = FastAPI()


@app.get("/protected")
async def protected(_key: str = Depends(verify_api_key)):
    return {"ok": True}


def test_no_key_returns_401():
    client = TestClient(app)
    resp = client.get("/protected")
    assert resp.status_code == 401


def test_wrong_key_returns_401():
    client = TestClient(app)
    resp = client.get("/protected", headers={"Authorization": "Bearer wrong-key"})
    assert resp.status_code == 401


def test_correct_key_returns_200():
    client = TestClient(app)
    resp = client.get("/protected", headers={"Authorization": f"Bearer {settings.api_key}"})
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


if __name__ == "__main__":
    test_no_key_returns_401()
    test_wrong_key_returns_401()
    test_correct_key_returns_200()
    print("All auth tests passed.")
