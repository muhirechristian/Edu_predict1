"""One shared password for a small, trusted group. Not individual accounts.

Signing in sets a cookie holding an expiry time and a signature that only this
running server can create. Restarting the server signs everyone out.
"""
import hashlib
import hmac
import secrets
import time

COOKIE = "edupredict_session"
LIFETIME = 8 * 60 * 60
MAX_FAILURES, WINDOW = 5, 5 * 60


class Auth:
    def __init__(self, password: str):
        self._password = password.encode()
        self._key = secrets.token_bytes(32)
        self._failures: list[float] = []

    def locked(self) -> bool:
        now = time.monotonic()
        self._failures = [t for t in self._failures if now - t < WINDOW]
        return len(self._failures) >= MAX_FAILURES

    def check(self, attempt: str) -> bool:
        good = hmac.compare_digest(attempt.encode(), self._password)  # takes the same time right or wrong
        if not good:
            self._failures.append(time.monotonic())
        return good

    def _sign(self, expiry: str) -> str:
        return hmac.new(self._key, expiry.encode(), hashlib.sha256).hexdigest()

    def issue(self, now: float | None = None) -> str:
        expiry = str(int((now or time.time()) + LIFETIME))
        return f"{expiry}.{self._sign(expiry)}"

    def valid(self, token: str | None) -> bool:
        expiry, _, signature = (token or "").partition(".")
        return (expiry.isdigit() and hmac.compare_digest(signature.encode(), self._sign(expiry).encode())
                and int(expiry) > time.time())
