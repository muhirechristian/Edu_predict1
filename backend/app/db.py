"""SQLite storage for the model registry and prediction history."""
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    algorithm TEXT NOT NULL,
    dataset_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    trained_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    features TEXT NOT NULL,
    metrics TEXT NOT NULL,
    file_name TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id INTEGER NOT NULL REFERENCES models(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    inputs TEXT NOT NULL,
    predicted_category TEXT NOT NULL,
    probabilities TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS datasets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provenance TEXT NOT NULL,
    synthetic INTEGER NOT NULL,
    rows INTEGER NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    report_type TEXT NOT NULL,
    format TEXT NOT NULL,
    model_id INTEGER REFERENCES models(id),
    file_name TEXT NOT NULL
);
"""


@contextmanager
def connect(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:  # commits on success, rolls back on error
            connection.executescript(SCHEMA)
            yield connection
    finally:
        connection.close()


def as_dict(row: sqlite3.Row) -> dict:
    record = dict(row)
    for key in ("features", "metrics", "inputs", "probabilities"):
        if key in record:
            record[key] = json.loads(record[key])
    if "is_active" in record:
        record["is_active"] = bool(record["is_active"])
    return record
