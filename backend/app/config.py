"""Settings, read from environment variables with safe development defaults."""
import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _int(name: str, default: int, low: int, high: int) -> int:
    raw = os.getenv(name, str(default))
    try:
        value = int(raw)
    except ValueError:
        raise ValueError(f"{name} must be a whole number, got {raw!r}") from None
    if not low <= value <= high:
        raise ValueError(f"{name} must be between {low} and {high}, got {value}")
    return value


@dataclass(frozen=True)
class Settings:
    db_path: Path
    seed: int
    port: int
    max_upload_mb: int = 2
    password: str | None = None
    allowed_hosts: tuple[str, ...] = ()
    host: str = "127.0.0.1"

    def __post_init__(self):
        if self.password is not None and len(self.password) < 12:
            raise ValueError("EDUPREDICT_PASSWORD must be at least 12 characters.")
        if self.host not in ("127.0.0.1", "localhost") and not self.password:
            raise ValueError("Set EDUPREDICT_PASSWORD before accepting connections from other computers.")

    @property
    def model_dir(self) -> Path:
        return self.db_path.parent / "models"

    @property
    def dataset_dir(self) -> Path:
        return self.db_path.parent / "datasets"


def load_settings() -> Settings:
    db = Path(os.getenv("EDUPREDICT_DB_PATH", "backend/storage/edupredict.db"))
    return Settings(
        db_path=db if db.is_absolute() else ROOT / db,
        seed=_int("EDUPREDICT_RANDOM_SEED", 42, 0, 2**31 - 1),
        port=_int("EDUPREDICT_API_PORT", 8000, 1, 65535),
        max_upload_mb=_int("EDUPREDICT_MAX_UPLOAD_MB", 2, 1, 50),
        password=os.getenv("EDUPREDICT_PASSWORD") or None,
        allowed_hosts=tuple(h.strip() for h in os.getenv("EDUPREDICT_ALLOWED_HOSTS", "").split(",") if h.strip()),
        host=os.getenv("EDUPREDICT_HOST", "127.0.0.1"),
    )
