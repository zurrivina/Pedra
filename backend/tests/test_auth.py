import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from jose import jwt

from app.api.auth import SECRET_KEY, create_access_token

BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_import_fails_without_secret_key():
    """The JWT signing key must be required, not fall back to a known default."""
    env = {k: v for k, v in os.environ.items() if k != "SECRET_KEY"}
    result = subprocess.run(
        [sys.executable, "-c", "import app.api.auth"],
        env=env, cwd=BACKEND_DIR, capture_output=True, text=True,
    )
    assert result.returncode != 0
    assert "SECRET_KEY" in result.stderr


def test_failed_logins_are_rate_limited(client):
    from app.api import auth

    auth._failed_logins.clear()
    bad = {"username": "nobody", "password": "wrong-pass"}
    for _ in range(auth.MAX_FAILED_LOGINS):
        assert client.post("/api/v1/auth/token", data=bad).status_code == 401
    assert client.post("/api/v1/auth/token", data=bad).status_code == 429
    auth._failed_logins.clear()


PROTECTED_POSTS = [
    "/api/v1/sync/import",
]


def _token(sub, key=SECRET_KEY, delta=timedelta(minutes=5)):
    return jwt.encode({"sub": sub, "exp": datetime.now(timezone.utc) + delta}, key, algorithm="HS256")


@pytest.mark.parametrize("url", PROTECTED_POSTS)
def test_protected_post_without_token_is_401(client, url):
    assert client.post(url, json={"name": "X"}).status_code == 401


@pytest.mark.parametrize("make_token", [
    lambda: create_access_token({"sub": "boss"}, expires_delta=timedelta(seconds=-1)),
    lambda: _token("boss", key="other-key"),
    lambda: _token("ghost"),
], ids=["expired", "wrong-key", "unknown-user"])
@pytest.mark.parametrize("url", PROTECTED_POSTS)
def test_protected_post_with_bad_token_is_401(client, admin_headers, url, make_token):
    headers = {"Authorization": f"Bearer {make_token()}"}
    assert client.post(url, json={"name": "X"}, headers=headers).status_code == 401


def test_login_wrong_password_is_401(client, admin_headers):
    resp = client.post("/api/v1/auth/token", data={"username": "boss", "password": "nope"})
    assert resp.status_code == 401
